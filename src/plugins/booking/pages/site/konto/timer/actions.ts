"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/customer";
import { afterForTenant, hasModule } from "@/lib/tenant/context";
import { getBookingByPublicId } from "../../../../lib/data";
import { cancelWithRefund } from "../../../../lib/payment";
import { getBookingRules } from "../../../../lib/settings";
import { sendBookingCancelledEmail } from "@/lib/email/notify";
import { pushToAdminsLater } from "@/lib/push/admin";
import { urgencyForTime } from "@/lib/push/kinds";
import { cancelText } from "@/lib/push/text";

/** The customer cancels their own booking, until the deadline in the booking rules */
export async function cancelMyBooking(formData: FormData) {
  if (!(await hasModule("booking"))) return;
  const customer = await getCustomer();
  if (!customer) return;
  const booking = await getBookingByPublicId(String(formData.get("id") ?? ""));
  if (!booking || booking.customerUserId !== customer.id || booking.status !== "confirmed") return;
  const { cancelHours } = await getBookingRules();
  if (booking.startsAt.getTime() - Date.now() < cancelHours * 3600_000) return;
  // Paid online: the card payment is refunded and the gift card amount put back
  const refundOre = await cancelWithRefund(booking.id, "kunde");
  // The customer gets a confirmation, the clinic an e-mail (Ryan 2026-11-30: the clinic was not told)
  await afterForTenant(() => sendBookingCancelledEmail(booking.id, refundOre, { notifyClinic: true }));
  // To the phones (docs/mobilapp.md): the time only; through Focus when it is within a day
  await pushToAdminsLater("avbestilling", cancelText(booking.id, booking.startsAt), urgencyForTime(booking.startsAt, 24));
  revalidatePath("/konto/timer");
  // Back to the list with a message (Ryan 2026-11-30: nothing was said after cancelling)
  redirect(`/konto/timer?avbestilt=${refundOre > 0 ? "refundert" : "1"}`);
}
