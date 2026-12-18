import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { sendBookingReminderEmail } from "@/lib/email/notify";
import { expireHolds } from "./data";
import { captureDueVipps, settleExpiredVippsHolds } from "./payment";

// The hourly booking cron (/api/cron/plugin/booking, src/plugins/booking/jobs.ts), per business with the module on.

/**
 * Reminder e-mail the day before. Only for bookings made more than a day ahead (the confirmation is
 * reminder enough otherwise). Each booking is claimed with reminder_sent_at before sending, so two
 * runs never send twice; a move clears it, so the new time gets its own reminder.
 */
export async function sendReminders(): Promise<number> {
  const { rows } = await getDb().execute<{ id: number }>(sql`
    update bookings set reminder_sent_at = now()
    where status = 'confirmed' and reminder_sent_at is null and customer_email <> ''
      and starts_at > now() + interval '2 hours' and starts_at <= now() + interval '24 hours'
      and created_at < starts_at - interval '24 hours'
    returning id`);
  for (const { id } of rows) {
    await sendBookingReminderEmail(id).catch((error) => console.error("[booking] reminder failed", { bookingId: id, error: String(error) }));
  }
  return rows.length;
}

/** Bookings that ended more than 12 hours ago and were not marked count as attended (the admin can still change it) */
export async function completePast(): Promise<number> {
  const { rows } = await getDb().execute<{ id: number }>(sql`
    update bookings set status = 'completed', updated_at = now()
    where status = 'confirmed' and ends_at < now() - interval '12 hours'
    returning id`);
  return rows.length;
}

export async function runBookingJobs() {
  // Vipps first: a payment approved at the last minute confirms the time instead of losing it
  await settleExpiredVippsHolds();
  const expired = await expireHolds();
  const reminders = await sendReminders();
  const completed = await completePast();
  // Attended or missed times paid with Vipps: take the reservation
  const captured = await captureDueVipps();
  return { expired, reminders, completed, captured };
}
