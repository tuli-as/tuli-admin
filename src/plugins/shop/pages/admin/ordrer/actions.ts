"use server";

import { creditBonus } from "@/plugins/club/api/bonus";
import { resendOrderConfirmation, sendOrderCancelledEmail, sendOrderShippedEmail } from "@/lib/email/notify";
import { isEmailConfigured } from "@/lib/email/send";
import { refundOrderPayment } from "@/lib/stripe/checkout";
import { captureVippsOrder, refundVippsOrder } from "@/lib/payments/vipps-orders";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { cancelPaidOrder, deleteUnpaidOrder, getOrder, updateOrder } from "../../../api/orders";
import { createShipment, isProfraktStage, orderParcel, ShippingError } from "../../../api/shipping";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { afterForTenant } from "@/lib/tenant/context";

function orderId(formData: FormData): number {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) throw new Error("Invalid order id");
  return id;
}

async function refresh(id: number) {
  await revalidateSitePath("/admin", "layout");
  await revalidateSitePath(`/admin/ordrer/${id}`);
}

export interface ShipState {
  error?: string;
}

/**
 * Marked as sent, or ready for pickup: a Vipps payment is captured now (Vipps only reserves until the
 * goods are sent or ready), and the customer gets an e-mail.
 */
export async function markShipped(_prev: ShipState, formData: FormData): Promise<ShipState> {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  const order = await getOrder(id);
  if (order?.status !== "paid") return { error: "Ordren kan ikke markeres som sendt." };
  if (order.paymentProvider === "vipps") {
    try {
      await captureVippsOrder(order);
    } catch (error) {
      console.error("[orders] Vipps capture failed", { orderId: id, error: String(error) });
      return { error: "Vipps kunne ikke trekke betalingen, så ordren er ikke markert som sendt. Prøv igjen om litt." };
    }
  }
  await updateOrder(id, {
    status: "shipped",
    shippedAt: new Date(),
    trackingNumber: String(formData.get("trackingNumber") ?? "").trim().slice(0, 100),
  });
  await creditBonus(order).catch((error) => console.error("[bonus] could not credit", { orderId: id, error: String(error) }));
  await afterForTenant(() => sendOrderShippedEmail(id));
  await refresh(id);
  return {};
}

export async function markNotShipped(formData: FormData) {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  const order = await getOrder(id);
  if (order?.status !== "shipped") return;
  await updateOrder(id, { status: "paid", shippedAt: null });
  await refresh(id);
}

export interface CancelState {
  error?: string;
}

/** Refunds the payment in Stripe, then cancels: stock and gift card back, e-mail to the customer */
export async function cancelOrder(_prev: CancelState, formData: FormData): Promise<CancelState> {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  const order = await getOrder(id);
  if (!order || (order.status !== "paid" && order.status !== "shipped")) return { error: "Ordren kan ikke kanselleres." };
  try {
    if (order.paymentProvider === "vipps") await refundVippsOrder(order);
    else await refundOrderPayment(order);
  } catch (error) {
    console.error("[orders] refund failed", { orderId: id, error: String(error) });
    const where = order.paymentProvider === "vipps" ? "Vipps" : "Stripe";
    return { error: `${where} kunne ikke betale tilbake. Ordren er ikke kansellert. Prøv igjen, eller refunder i ${where} og kanseller etterpå.` };
  }
  if (await cancelPaidOrder(id)) await afterForTenant(() => sendOrderCancelledEmail(id));
  // Items went back in stock
  await revalidateSitePath("/", "layout");
  return {};
}

export async function deleteOrder(formData: FormData) {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  await deleteUnpaidOrder(id);
  await revalidateSitePath("/admin", "layout");
  redirect("/admin/ordrer?status=ufullfort");
}

export async function saveOrderNote(formData: FormData) {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  await updateOrder(id, { note: String(formData.get("note") ?? "").slice(0, 2000) });
  await refresh(id);
}

export interface LabelState {
  error?: string;
}

/** Creates the shipment in Profrakt: label to print, and the tracking number on the order */
export async function createShippingLabel(_prev: LabelState, formData: FormData): Promise<LabelState> {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  const order = await getOrder(id);
  if (!order || order.status !== "paid" || order.shippingMethod !== "post") return { error: "Ordren skal ikke sendes." };
  if (order.shipmentId) return { error: "Det finnes allerede en fraktetikett for denne ordren." };
  if (!order.addressLine1 || !order.postalCode) return { error: "Ordren mangler leveringsadresse." };

  const weight = Number(formData.get("weight"));
  if (!Number.isFinite(weight) || weight < 1 || weight > 35000) return { error: "Skriv inn vekten i gram (1–35 000)." };

  try {
    // The shipping product chosen on the order («agreement:product»); checked against labelProducts in shipping.ts
    const [agreement, product] = String(formData.get("product") ?? "").split(":");
    const chosen = Number(agreement) && product ? { agreement: Number(agreement), product } : undefined;
    // Without the customer's e-mail and phone only in Profrakt's test environment
    const test = formData.get("test") === "on" && (await isProfraktStage());
    // The parcel's own size when it is one product with a size entered (src/plugins/shop/shared/parcel.ts)
    const { size } = await orderParcel(id);
    const shipment = await createShipment(order, weight, { test, product: chosen, size });
    await updateOrder(id, {
      shipmentId: shipment.id,
      labelUrl: shipment.labelUrl,
      trackingUrl: shipment.trackingUrl,
      trackingNumber: shipment.trackingNumber || order.trackingNumber,
    });
  } catch (error) {
    if (error instanceof ShippingError) return { error: `Profrakt: ${error.message}` };
    console.error("[profrakt] could not create shipment", { orderId: id, error: String(error) });
    return { error: "Kunne ikke lage fraktetikett akkurat nå. Prøv igjen." };
  }
  await refresh(id);
  return {};
}

/**
 * Takes the label off the order (a test, or a mistake) so a new one can be made. Profrakt has
 * no way to delete a shipment, but an unused label costs nothing and no pickup is ordered.
 */
export async function removeShippingLabel(formData: FormData) {
  await requireAdmin("/admin/ordrer");
  const id = orderId(formData);
  const order = await getOrder(id);
  if (!order?.shipmentId || order.status !== "paid") return;
  await updateOrder(id, { shipmentId: "", labelUrl: "", trackingUrl: "", trackingNumber: "" });
  await refresh(id);
}

export interface ResendState {
  sent?: boolean;
  error?: string;
}

export async function resendReceipt(_prev: ResendState, formData: FormData): Promise<ResendState> {
  await requireAdmin("/admin/ordrer");
  if (!(await isEmailConfigured())) return { error: "E-post er ikke satt opp ennå. Ta kontakt med Tuli." };
  return (await resendOrderConfirmation(orderId(formData))) ? { sent: true } : { error: "Kunne ikke sende. Prøv igjen om litt." };
}
