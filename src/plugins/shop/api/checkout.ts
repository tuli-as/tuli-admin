import "server-only";
import { customerGate } from "@/lib/live/gate";
import { headers } from "next/headers";
import { and, eq, gt, isNotNull, or } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import type { PaymentProvider } from "@/db/schema";
import { getCustomer } from "@/lib/auth/customer";
import { cancelPendingOrder, createPendingOrder, deleteUnpaidOrder, giftCardAmountFor, priceCart, type CartLineInput, type OrderStart, type PricedCart } from "./orders";
import { getGiftCardByCode, holdGiftCardForOrder, unusableReason } from "@/plugins/giftCards/api";
import { checkDiscount, discountHasRoom } from "@/plugins/discountCodes/api/discounts";
import { discountAmountFor } from "@/plugins/discountCodes/shared/discount-amount";
import { getStripe, isStripeConfigured } from "@/lib/stripe/config";
import { createCheckoutSession } from "@/lib/stripe/checkout";
import { isVippsConfigured, vippsPhone } from "@/lib/vipps";
import { ensureVippsWebhook, startVippsPayment } from "@/lib/payments/vipps-orders";
import { cleanPickupPoint, type PickupPoint } from "../shared/pickup-point";
import { bonusForCustomer, holdBonusForOrder } from "@/plugins/club/api/bonus";
import { bonusEarnedFor, bonusUsableFor } from "@/plugins/club/shared/bonus-rules";
import { afterForTenant, getSite, hasModule } from "@/lib/tenant/context";

// Starting a payment from the cart, shared by every business's cart (its own server actions call
// this): prices the cart again, checks codes, creates the pending order and sends the customer to
// Stripe or Vipps.

export function cleanCartInput(lines: CartLineInput[]): CartLineInput[] {
  if (!Array.isArray(lines)) return [];
  return lines.slice(0, 50).map((l) => ({
    productId: String(l.productId),
    variantId: l.variantId ? String(l.variantId) : undefined,
    quantity: Number(l.quantity),
  }));
}

/** Name and address typed in the cart, for businesses that ask for them before Vipps */
export interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
  addressLine1: string;
  postalCode: string;
  city: string;
}

/** The details cleaned up, or the first problem with what the customer typed in */
function checkDetails(input: CustomerDetails, pickup: boolean): CustomerDetails | { error: string } {
  const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
  const d: CustomerDetails = {
    name: clean(input?.name),
    email: clean(input?.email).toLowerCase(),
    phone: clean(input?.phone, 30),
    addressLine1: clean(input?.addressLine1),
    postalCode: clean(input?.postalCode, 4),
    city: clean(input?.city, 100),
  };
  if (!d.name) return { error: "Skriv inn navnet ditt." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return { error: "Skriv inn en gyldig e-postadresse." };
  if (!vippsPhone(d.phone)) return { error: "Skriv inn et norsk mobilnummer med åtte siffer." };
  if (!pickup) {
    if (!d.addressLine1) return { error: "Skriv inn adressen pakken skal sendes til." };
    if (!/^\d{4}$/.test(d.postalCode)) return { error: "Postnummeret må ha fire siffer." };
    if (!d.city) return { error: "Skriv inn poststed." };
  }
  return d;
}

export type CheckoutResult = { url: string } | { error: string; cart?: PricedCart };

export interface CheckoutOptions {
  giftCardCode?: string;
  discountCode?: string;
  pickupPoint?: PickupPoint | null;
  provider?: PaymentProvider;
  /** Pay part of the goods with the member's bonus */
  useBonus?: boolean;
  /** Chosen in the cart: "pickup" is free, for businesses with shipping.pickupInCart */
  delivery?: "post" | "pickup";
  /** Name and address typed in the cart (then Vipps is not asked to share the profile) */
  details?: CustomerDetails;
}

export async function startCheckout(lines: CartLineInput[], options: CheckoutOptions = {}): Promise<CheckoutResult> {
  const { giftCardCode, discountCode, pickupPoint, provider = "stripe", useBonus = false, delivery = "post" } = options;
  const vipps = provider === "vipps";
  const pickup = delivery === "pickup";
  // No orders before the business is live and its site is out (src/lib/live/gate.ts)
  const closed = await customerGate();
  if (closed) return { error: closed };
  if (pickup && !(await getSite()).shipping.pickupInCart) return { error: "Henting kan ikke velges i denne butikken." };
  // A shop that signed up itself sets its shipping price before it sends anything (Admin → Frakt)
  const ownShipping = await getSite();
  if (!pickup && ownShipping.industry && !ownShipping.shipping.setAt) return { error: "Frakten er ikke satt opp ennå. Ta kontakt med butikken." };
  let details: CustomerDetails | undefined;
  if (options.details) {
    const checked = checkDetails(options.details, pickup);
    if ("error" in checked) return checked;
    details = checked;
  }
  if (!hasDatabase() || (vipps ? !(await isVippsConfigured()) : !(await isStripeConfigured()))) {
    return { error: vipps ? "Vipps er ikke tilgjengelig akkurat nå. Velg «Gå til betaling» i stedet." : "Betaling i nettbutikken er ikke åpnet ennå." };
  }

  const cart = await priceCart(cleanCartInput(lines));
  if (cart.lines.length === 0) return { error: "Handlekurven er tom.", cart };
  // Something changed since the cart was shown: let the customer see it before paying
  if (cart.problems.length > 0) return { error: "Handlekurven er oppdatert. Se over før du går videre.", cart };

  const h = await headers();
  const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [customer, giftCardsOn, discountCodesOn, clubOn] = await Promise.all([
    getCustomer(),
    hasModule("giftCards"),
    hasModule("discountCodes"),
    hasModule("club"),
  ]);
  // Modules the business has switched off are refused here too, not only hidden in the cart
  if ((giftCardCode && !giftCardsOn) || (discountCode && !discountCodesOn)) {
    return { error: "Koden kan ikke brukes i denne butikken." };
  }
  // The code is checked again here: the cart, the customer or the code may have changed
  let discount: { code: string; amountOre: number } | undefined;
  if (discountCode) {
    const result = await checkDiscount(String(discountCode), cart.subtotalOre, customer);
    if ("error" in result) return { error: result.error };
    discount = { code: result.discount.code, amountOre: discountAmountFor(result.discount, cart.subtotalOre) };
  }

  // Bonus, for members: the part they use (checked against the balance now) and what the order gives
  let bonus: { useOre: number; earnOre: number } | undefined;
  if (customer && clubOn) {
    const { settings, member, balanceOre } = await bonusForCustomer(customer.id);
    if (member && settings.enabled) {
      const discountOre = discount?.amountOre ?? 0;
      const useOre = useBonus ? bonusUsableFor(balanceOre, settings, { subtotalOre: cart.subtotalOre, discountOre, shippingOre: cart.shippingOre }) : 0;
      bonus = { useOre, earnOre: bonusEarnedFor(cart.subtotalOre - discountOre - useOre, settings) };
    }
  }
  const offGoodsOre = (discount?.amountOre ?? 0) + (bonus?.useOre ?? 0);

  let giftCard: { code: string; amountOre: number } | undefined;
  if (giftCardCode) {
    const card = await getGiftCardByCode(String(giftCardCode).slice(0, 40));
    const reason = unusableReason(card);
    if (reason || !card) return { error: reason ?? "Fant ikke gavekortet." };
    // The gift card pays for what is left after the discount and bonus
    giftCard = { code: card.code, amountOre: giftCardAmountFor(card.balanceOre, { ...cart, subtotalOre: cart.subtotalOre - offGoodsOre }) };
  }

  const start: OrderStart = {
    ...(pickup ? { shippingMethod: "pickup", shippingOre: 0 } : {}),
    ...(details
      ? {
          email: details.email,
          name: details.name,
          phone: details.phone,
          ...(pickup ? {} : { addressLine1: details.addressLine1, postalCode: details.postalCode, city: details.city }),
        }
      : {}),
  };
  // A checkout the customer left on Stripe's page still holds the gift card or the bonus: closed first, so trying
  // again works at once
  // The same for a discount code the logged-in customer tried a moment ago (finding 17)
  const discountOf = discount && customer ? { code: discount.code, customerId: customer.id } : null;
  if (giftCard || (customer && bonus && bonus.useOre > 0) || discountOf) {
    await freeEarlierHolds(giftCard?.code ?? null, bonus?.useOre ? customer!.id : null, discountOf);
  }
  const order = await createPendingOrder(cart, customer, giftCard, pickup ? null : cleanPickupPoint(pickupPoint), discount, bonus, start);
  // A code with a limit: checked again now that this order holds a use, so its last use goes to one order only
  // (security review 2026-12-16, finding 17)
  if (discount && !(await discountHasRoom(discount.code))) {
    await deleteUnpaidOrder(order.id);
    return { error: "Denne rabattkoden er brukt opp. Fjern den og prøv igjen." };
  }
  // The gift card and the bonus are taken now, so the same balance cannot pay for two orders at once
  const card = giftCard ? await getGiftCardByCode(giftCard.code) : null;
  if (giftCard && !(card && (await holdGiftCardForOrder(card.id, order.id, giftCard.amountOre)))) {
    await deleteUnpaidOrder(order.id);
    return { error: "Gavekortet har ikke nok saldo lenger. Sjekk saldoen og prøv igjen." };
  }
  if (customer && bonus && !(await holdBonusForOrder(customer.id, order.id, bonus.useOre))) {
    await deleteUnpaidOrder(order.id);
    return { error: "Bonusen er brukt på en annen ordre. Se over handlekurven og prøv igjen." };
  }

  if (vipps) {
    try {
      const url = await startVippsPayment(order, baseUrl, details ? vippsPhone(details.phone) : undefined);
      // Make sure Vipps tells us about the result, without delaying the customer
      await afterForTenant(() => ensureVippsWebhook().catch((error) => console.error("[vipps] could not register webhook", String(error))));
      return { url };
    } catch (error) {
      console.error("[checkout] could not start Vipps payment", { orderId: order.id, error: String(error) });
      await deleteUnpaidOrder(order.id);
      return { error: "Vi fikk ikke kontakt med Vipps. Prøv igjen om litt, eller velg «Gå til betaling»." };
    }
  }

  try {
    const session = await createCheckoutSession(order, cart, baseUrl);
    await getDb().update(schema.orders).set({ stripeSessionId: session.id }).where(eq(schema.orders.id, order.id));
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return { url: session.url };
  } catch (error) {
    console.error("[checkout] could not create Stripe session", { orderId: order.id, error: String(error) });
    await deleteUnpaidOrder(order.id);
    return { error: "Vi fikk ikke kontakt med betalingen. Prøv igjen om litt." };
  }
}

/** Unpaid card checkouts holding the same gift card, the member's bonus or the customer's discount code: the payment page is closed, and what it held given back */
async function freeEarlierHolds(giftCardCode: string | null, customerId: string | null, discountOf: { code: string; customerId: string } | null = null) {
  const o = schema.orders;
  const holding = [
    ...(giftCardCode ? [and(eq(o.giftCardCode, giftCardCode), gt(o.giftCardOre, 0))] : []),
    ...(customerId ? [and(eq(o.customerId, customerId), gt(o.bonusOre, 0))] : []),
    ...(discountOf ? [and(eq(o.customerId, discountOf.customerId), eq(o.discountCode, discountOf.code))] : []),
  ];
  const earlier = await getDb()
    .select({ id: o.id, stripeSessionId: o.stripeSessionId })
    .from(o)
    .where(and(eq(o.status, "pending"), isNotNull(o.stripeSessionId), or(...holding)));
  for (const e of earlier) {
    try {
      await (await getStripe()).checkout.sessions.expire(e.stripeSessionId!);
    } catch {
      continue; // Already paid or expired: the webhook takes it from there
    }
    await cancelPendingOrder(e.id);
  }
}
