import "server-only";
import { afterForTenant } from "@/lib/tenant/context";
import { sendBookingCancelledEmail, sendBookingConfirmedEmails, sendBookingMovedEmail } from "@/lib/email/notify";
import { createBooking, getBooking, moveBooking, type BookingService } from "./data";
import { cancelWithRefund } from "./payment";

// What the business does with a booking, wherever it is done from: Admin → Booking (server actions) and an AI
// assistant with a key (src/lib/api/operations.ts, docs/mcp.md). The same checks, the same e-mails to the
// customer, and the same refunds, so the admin and the assistant can never behave differently.

export interface BusinessBooking {
  service: BookingService;
  /** null = the first free member of staff */
  staffId: number | null;
  start: Date;
  customer: { name: string; email: string; phone: string; message: string };
  /** Who made it: the admin's e-mail, or «agent:<key name>» */
  createdBy: string;
  source: "admin" | "agent";
  /**
   * The admin may book unpublished services and from the start of today, ignoring notice and limits.
   * An assistant books like a customer: the booking rules apply.
   */
  admin: boolean;
  extraMin?: number;
}

/** A booking the business makes (paid in the clinic, confirmed); the customer gets the confirmation e-mail */
export async function bookForBusiness(input: BusinessBooking) {
  const result = await createBooking({
    service: input.service,
    staffId: input.staffId,
    start: input.start,
    customer: input.customer,
    payment: "clinic",
    status: "confirmed",
    source: input.source,
    createdBy: input.createdBy,
    admin: input.admin,
    extraMin: input.extraMin,
  });
  if ("error" in result) return result;
  const bookingId = result.booking.id;
  await afterForTenant(() => sendBookingConfirmedEmails(bookingId, { notifyClinic: false }));
  return result;
}

/** Moves a booking; the customer gets the e-mail about the new time */
export async function moveForBusiness(id: number, start: Date, staffId: number) {
  const result = await moveBooking(id, start, staffId);
  if ("error" in result) return result;
  await afterForTenant(() => sendBookingMovedEmail(id));
  return result;
}

/**
 * Cancels a booking: paid online, the money goes back (card refunded, gift card put back), and a confirmed
 * booking still ahead gets the cancellation e-mail. `by` is who cancelled («bedrift:<e-mail>» when the
 * business called it off, so no fee follows). Returns what went back to the customer, in øre.
 */
export async function cancelForBusiness(id: number, by: string): Promise<number> {
  const data = await getBooking(id);
  if (!data) return 0;
  const refundOre = await cancelWithRefund(id, by);
  if (data.booking.status === "confirmed" && data.booking.startsAt > new Date()) {
    await afterForTenant(() => sendBookingCancelledEmail(id, refundOre));
  }
  return refundOre;
}
