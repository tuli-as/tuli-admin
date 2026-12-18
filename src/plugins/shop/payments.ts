import { sendOrderPaidEmails } from "@/lib/email/notify";
import { cancelPendingOrder, markOrderPaid } from "./api/orders";
import { afterForTenant } from "@/lib/tenant/context";
import { definePluginPayments, paymentIntentId } from "../define-payments";

// An order in the shop (createCheckoutSession in src/lib/stripe/checkout.ts): the Checkout without a kind of
// its own. Orders paid with Vipps are found by their reference in src/lib/payments/vipps-orders.ts.
export default definePluginPayments({
  id: "shop",
  checkoutDefault: {
    paid: async (session) => {
      const orderId = Number(session.metadata?.orderId);
      if (!orderId) return false;

      const giftCardOre = Number(session.metadata?.giftCardOre ?? 0);
      const shipping = session.collected_information?.shipping_details;
      const address = shipping?.address;
      const rate = session.shipping_cost?.shipping_rate;
      const method =
        session.metadata?.delivery === "pickup" || (rate && typeof rate !== "string" && rate.metadata?.method === "pickup") ? "pickup" : "post";
      const newlyPaid = await markOrderPaid(orderId, {
        email: session.customer_details?.email ?? undefined,
        name: shipping?.name ?? session.customer_details?.name ?? undefined,
        phone: session.customer_details?.phone ?? undefined,
        addressLine1: address?.line1 ?? undefined,
        addressLine2: address?.line2 ?? undefined,
        postalCode: address?.postal_code ?? undefined,
        city: address?.city ?? undefined,
        country: address?.country ?? undefined,
        paymentIntentId: paymentIntentId(session.payment_intent),
        shippingMethod: method,
        shippingOre: session.shipping_cost?.amount_total ?? undefined,
        // Promotion codes only; a gift card is kept separately on the order (giftCardOre)
        discountOre: Math.max(0, (session.total_details?.amount_discount ?? 0) - giftCardOre),
        discountCode: session.discounts
          ?.map((d) => (d.promotion_code && typeof d.promotion_code !== "string" ? d.promotion_code.code : ""))
          .filter(Boolean)
          .join(", "),
        totalOre: session.amount_total ?? undefined,
      });
      // Only the first of the webhook and the confirmation page gets here with newlyPaid
      if (newlyPaid) await afterForTenant(() => sendOrderPaidEmails(orderId));
      return true;
    },
    failed: async (session) => {
      const orderId = Number(session.metadata?.orderId);
      if (orderId) await cancelPendingOrder(orderId);
    },
  },
});
