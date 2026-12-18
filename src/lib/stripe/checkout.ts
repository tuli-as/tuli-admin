import "server-only";
import Stripe from "stripe";
import { getStripe, platformFeeOre } from "./config";
import type { Order, PricedCart } from "@/plugins/shop/api/orders";
import type { GiftCard } from "@/plugins/giftCards/api";
import { formatPrice } from "@/lib/utils";
import { pickupPointLine } from "@/plugins/shop/shared/pickup-point";
import { getTenant, hasModule } from "@/lib/tenant/context";
import { checkoutHandler } from "@/plugins/payments";

// Stripe Checkout: Stripe's own payment page collects the address and payment
// (card, Klarna etc. – whichever methods are switched on in the Stripe dashboard).

export async function createCheckoutSession(order: Order, cart: PricedCart, baseUrl: string) {
  const isPublicUrl = (url: string) => url.startsWith("https://");
  const stripe = (await getStripe());

  // The discount code, bonus and gift card (all from the cart) become one one-off coupon on the
  // items. The order keeps them apart: a discount lowers the MVA base, a gift card is payment.
  const offOre = order.discountOre + order.giftCardOre;
  const couponName = [
    order.discountCode && `Rabatt ${order.discountCode}`,
    order.bonusOre > 0 && "Bonus",
    order.giftCardOre > 0 && `Gavekort ${order.giftCardCode}`,
  ]
    .filter(Boolean)
    .join(" + ");
  const coupon =
    offOre > 0
      ? await stripe.coupons.create({
          amount_off: offOre,
          currency: "nok",
          duration: "once",
          max_redemptions: 1,
          name: couponName.slice(0, 40),
          metadata: { orderId: String(order.id) },
        })
      : null;

  // Without the discount code module, codes made in the Stripe dashboard can be used on the payment page
  const stripeCodes = !coupon && !(await hasModule("discountCodes"));
  // Tuli's fee (Stripe Connect only, 0 until the price is decided)
  const feeOre = await platformFeeOre(order.totalOre);
  const pickup = order.shippingMethod === "pickup";

  return stripe.checkout.sessions.create({
    mode: "payment",
    locale: "nb",
    currency: "nok",
    client_reference_id: String(order.id),
    metadata: { orderId: String(order.id), giftCardOre: String(order.giftCardOre), delivery: order.shippingMethod },
    customer_email: order.email || undefined,
    ...(coupon ? { discounts: [{ coupon: coupon.id }] } : {}),
    ...(stripeCodes ? { allow_promotion_codes: true } : {}),
    ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
    line_items: cart.lines.map((l) => ({
      quantity: l.quantity,
      price_data: {
        currency: "nok",
        unit_amount: l.unitPriceOre,
        product_data: {
          name: l.variantName ? `${l.name} – ${l.variantName}` : l.name,
          images: isPublicUrl(l.image) ? [l.image] : [],
        },
      },
    })),
    phone_number_collection: { enabled: true },
    // Pickup (chosen in the cart): no address and no shipping on the payment page
    ...(pickup ? {} : { shipping_address_collection: { allowed_countries: ["NO" as const] }, shipping_options: shippingOptions(order, cart) }),
    // The order holds a gift card, bonus or a use of a discount code from the start (src/plugins/shop/api/checkout.ts):
    // given back sooner than Stripe's 24 hours when the customer leaves the page (31 minutes; Stripe's shortest is 30;
    // DISCOUNT_HOLD_MINUTES counts on it)
    ...(order.giftCardOre > 0 || order.bonusOre > 0 || order.discountCode ? { expires_at: Math.floor(Date.now() / 1000) + 31 * 60 } : {}),
    success_url: `${baseUrl}/bekreftelse?ordre=${order.publicId}`,
    cancel_url: `${baseUrl}/handlekurv`,
  });
}

function shippingOptions(order: Order, cart: PricedCart): Stripe.Checkout.SessionCreateParams.ShippingOption[] {
  return [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          // Stripe allows 100 characters here
          display_name: `${cart.shippingOre === 0 ? "Gratis frakt" : "Frakt"} til ${
            order.pickupPoint ? pickupPointLine(order.pickupPoint) : "nærmeste hentested (Posten/Bring)"
          }`.slice(0, 100),
          fixed_amount: { amount: cart.shippingOre, currency: "nok" },
          delivery_estimate: {
            minimum: { unit: "day", value: 2 },
            maximum: { unit: "day", value: 7 },
          },
          metadata: { method: "post" },
        },
      },
  ];
}

/** Gift card bought online: Stripe's payment page, no shipping and no discount codes */
export async function createGiftCardCheckoutSession(
  card: GiftCard,
  baseUrl: string,
  /** Gift card campaign: a bonus card to the buyer once paid */
  bonus: { ore: number; campaignId: number } | null = null
) {
  const feeOre = await platformFeeOre(card.amountOre);
  return (await getStripe()).checkout.sessions.create({
    mode: "payment",
    locale: "nb",
    currency: "nok",
    ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
    client_reference_id: `gavekort-${card.id}`,
    metadata: {
      kind: "giftcard",
      giftCardId: String(card.id),
      ...(bonus ? { bonusOre: String(bonus.ore), campaignId: String(bonus.campaignId) } : {}),
    },
    customer_email: card.buyerEmail || undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "nok",
          unit_amount: card.amountOre,
          product_data: {
            name: `Gavekort ${formatPrice(card.amountOre / 100)}`,
            description: [
              card.recipientName ? `Til ${card.recipientName}` : `${(await getTenant()).name} gavekort`,
              bonus && `+ bonusgavekort på ${formatPrice(bonus.ore / 100)} til deg`,
            ]
              .filter(Boolean)
              .join(". "),
          },
        },
      },
    ],
    success_url: `${baseUrl}/gavekort/kort/${card.publicId}`,
    cancel_url: `${baseUrl}/gavekort`,
  });
}

/** Copies a paid Stripe session onto what was bought: an order, a gift card, a booking or a course. Returns false when it is not paid (yet). */
export async function syncPaidSession(sessionId: string): Promise<boolean> {
  // Fetch it fresh, with the chosen shipping option expanded
  const session = await (await getStripe()).checkout.sessions.retrieve(sessionId, {
    expand: ["shipping_cost.shipping_rate", "discounts.promotion_code"],
  });
  if (session.payment_status !== "paid") return false;

  // The plugin that made it (`metadata.kind`, src/plugins/<id>/payments.ts); without a kind, an order in the shop
  const handler = checkoutHandler(session.metadata?.kind);
  return handler ? handler.paid(session) : false;
}

/**
 * Refunds what the customer paid through Stripe for an order (card, Klarna …). Safe to call
 * twice: the idempotency key stops a second refund, and an order already refunded by hand in
 * the Stripe dashboard counts as refunded.
 */
export async function refundOrderPayment(order: Pick<Order, "id" | "totalOre" | "stripePaymentIntentId">): Promise<void> {
  if (order.totalOre <= 0 || !order.stripePaymentIntentId) return;
  try {
    await (await getStripe()).refunds.create(
      { payment_intent: order.stripePaymentIntentId, reason: "requested_by_customer", metadata: { orderId: String(order.id) } },
      { idempotencyKey: `refund-order-${order.id}` }
    );
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === "charge_already_refunded") return;
    throw error;
  }
}
