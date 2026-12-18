import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { cancelPendingOrder, markOrderPaid, type Order } from "@/plugins/shop/api/orders";
import { sendOrderPaidEmails } from "@/lib/email/notify";
import { getSetting, setSetting } from "@/lib/settings";
import { getSite, getTenant } from "@/lib/tenant/context";
import {
  cancelPayment,
  capturePayment,
  createPayment,
  deleteWebhook,
  getPayment,
  listWebhooks,
  newReference,
  refundPayment,
  registerWebhook,
} from "@/lib/vipps";
import { afterForTenant } from "@/lib/tenant/context";
import { VIPPS_HANDLERS } from "@/plugins/payments";

// Orders paid with Vipps: start the payment, read the result (return page, webhook or the daily
// check), capture when shipped, and cancel or refund.

/** Starts a Vipps payment for a pending order. Returns where to send the customer. */
export async function startVippsPayment(order: Order, baseUrl: string, phone?: string): Promise<string> {
  const reference = await newReference(order.id);
  await getDb().update(schema.orders).set({ paymentProvider: "vipps", vippsReference: reference }).where(eq(schema.orders.id, order.id));
  const { redirectUrl } = await createPayment({
    reference,
    amountOre: order.totalOre,
    description: `${(await getTenant()).name} – ordre ${order.id}`,
    returnUrl: `${baseUrl}/bekreftelse?ordre=${order.publicId}`,
    phone,
  });
  return redirectUrl;
}

export type VippsSyncResult = "paid" | "cancelled" | "pending";

/** Brings a pending Vipps order up to date with Vipps. Safe to call many times. */
export async function syncVippsOrder(order: Pick<Order, "id" | "vippsReference" | "status">): Promise<VippsSyncResult> {
  if (!order.vippsReference || order.status !== "pending") return order.status === "pending" ? "pending" : "paid";
  const payment = await getPayment(order.vippsReference);

  if (payment.state === "AUTHORIZED") {
    const user = payment.userDetails ?? {};
    const address = user.addresses?.[0];
    const newlyPaid = await markOrderPaid(order.id, {
      email: user.email,
      name: [user.firstName, user.lastName].filter(Boolean).join(" ") || undefined,
      phone: user.mobileNumber ? `+${user.mobileNumber.replace(/^\+/, "")}` : undefined,
      addressLine1: address?.addressLine1,
      addressLine2: address?.addressLine2,
      postalCode: address?.postCode,
      city: address?.city,
      country: address?.country,
      // Delivery stays as chosen in the cart ("post" unless the customer chose pickup)
      totalOre: payment.aggregate.authorizedAmount.value,
    });
    if (newlyPaid) await afterForTenant(() => sendOrderPaidEmails(order.id));
    return "paid";
  }
  if (payment.state === "ABORTED" || payment.state === "EXPIRED" || payment.state === "TERMINATED") {
    await cancelPendingOrder(order.id);
    return "cancelled";
  }
  return "pending";
}

export async function syncVippsReference(reference: string): Promise<VippsSyncResult | null> {
  const [order] = await getDb().select().from(schema.orders).where(eq(schema.orders.vippsReference, reference));
  if (order) return syncVippsOrder(order);
  // A payment in the cash register (src/lib/kasse/vipps.ts)
  if (/-k\d+-/.test(reference)) {
    const { syncCashVipps } = await import("@/lib/kasse/vipps");
    await syncCashVipps(reference);
  }
  // The plugins' own Vipps payments: a booking (`-t5-`, src/plugins/booking/payments.ts)
  for (const handler of VIPPS_HANDLERS) if (handler.reference.test(reference)) await handler.sync(reference);
  return null;
}

/** Takes the reserved money (when the order is shipped). Does nothing if already captured. */
export async function captureVippsOrder(order: Pick<Order, "id" | "vippsReference" | "capturedAt">): Promise<void> {
  if (!order.vippsReference || order.capturedAt) return;
  const { aggregate } = await getPayment(order.vippsReference);
  const remaining = aggregate.authorizedAmount.value - aggregate.capturedAmount.value - aggregate.cancelledAmount.value;
  if (remaining > 0) await capturePayment(order.vippsReference, remaining);
  await getDb()
    .update(schema.orders)
    .set({ capturedAt: new Date() })
    .where(and(eq(schema.orders.id, order.id), eq(schema.orders.vippsReference, order.vippsReference)));
}

/** Cancelling a paid Vipps order: refund what was taken, release what is only reserved */
export async function refundVippsOrder(order: Pick<Order, "vippsReference">): Promise<void> {
  if (!order.vippsReference) return;
  const { aggregate } = await getPayment(order.vippsReference);
  const toRefund = aggregate.capturedAmount.value - aggregate.refundedAmount.value;
  if (toRefund > 0) await refundPayment(order.vippsReference, toRefund);
  const reserved = aggregate.authorizedAmount.value - aggregate.capturedAmount.value - aggregate.cancelledAmount.value;
  if (reserved > 0) await cancelPayment(order.vippsReference);
}

// Webhooks: registered once; Vipps returns the signing secret only then, so it is stored

/** Where Vipps sends the business's payment events: its own domain */
export const webhookUrl = async () => `${(await getSite()).siteUrl}/api/vipps/webhook`;

export async function ensureVippsWebhook(): Promise<void> {
  if (await getSetting("vipps_webhook_secret")) return;
  const url = await webhookUrl();
  const { webhooks } = await listWebhooks();
  // One registered without us knowing the secret (lost) has to be replaced
  for (const w of webhooks.filter((w) => w.url === url)) await deleteWebhook(w.id);
  const { id, secret } = await registerWebhook(url);
  await setSetting("vipps_webhook_id", id);
  await setSetting("vipps_webhook_secret", secret);
}
