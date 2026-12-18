import "server-only";
import { formLinkFor } from "@/lib/journal/forms";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { getAdminEmails } from "@/lib/auth/admin";
import { getSetting, setSetting } from "@/lib/settings";
import { bonusBalance, orderBonusRows } from "@/plugins/club/api/bonus";
import { getOrder } from "@/plugins/shop/api/orders";
import { getBonusCardFor, getGiftCardById } from "@/plugins/giftCards/api";
import { trackingUrl } from "@/plugins/shop/api/shipping";
import { getBooking } from "@/plugins/booking/api";
import { getBookingRules } from "@/plugins/booking/api";
import { emailBaseUrl, sendEmail } from "./send";
import { bookingCancelledEmail, bookingCancelledNoticeEmail, bookingConfirmationEmail, bookingFeeEmail, bookingMovedEmail, bookingReminderEmail, newBookingNoticeEmail, type BookingEmail, giftCardEmail, giftCardNoticeEmail, newOrderNoticeEmail, newSignupNoticeEmail, orderCancelledEmail, orderConfirmationEmail, orderReadyForPickupEmail, orderShippedEmail } from "./templates";

// Who gets which e-mail. Called once, when an order or gift card becomes paid (or is sent),
// via after() so the customer never waits for the e-mail.

/**
 * Who hears about sales: the clinic's inbox (ORDER_NOTIFY_EMAIL, or the public e-mail) and every
 * admin (owners and Admin → Tilganger). One e-mail each, so one bad address cannot stop the rest.
 */
export async function salesRecipients(): Promise<string[]> {
  const inbox = ((await tenantSecret("ORDER_NOTIFY_EMAIL")) || (await getTenant()).settings.email).trim().toLowerCase();
  return [...new Set([inbox, ...(await getAdminEmails())])].filter(Boolean);
}

const SIGNUPS_KEY = "signups-notified-until";

/**
 * Tells the business about new customer accounts, one e-mail per account. Accounts are made both by the
 * sign-up form and by "Fortsett med Google" (Neon Auth creates those itself), so instead of
 * hooking into each, this looks for accounts newer than the last one reported. Called (via
 * after()) after sign-up, after the Google landing page, and by the daily cron as a safety net.
 * Admins are not reported.
 */
export async function notifyNewSignups() {
  const since = await getSetting(SIGNUPS_KEY);
  if (!since) {
    // First run: start from now, not with everyone who already has an account
    await setSetting(SIGNUPS_KEY, new Date().toISOString());
    return;
  }
  const db = getDb();
  const { rows } = await db.execute<{ name: string; email: string; createdAt: string; member: boolean; sms: boolean }>(sql`
    select u.name, lower(u.email) as email, u."createdAt"::text as "createdAt",
      (c.user_id is not null and c.left_at is null) as member,
      (c.user_id is not null and c.left_at is null and c.sms_consent_at is not null) as sms
    from neon_auth."user" u
    left join club_members c on c.user_id = u.id::text
    where u."createdAt" > ${since}::timestamptz
    order by u."createdAt"
    limit 20`);
  if (rows.length === 0) return;

  // Move the mark first, and only if no one else did: two calls at once must not both send
  // As Postgres wrote it, so no precision is lost (a rounded mark could report the last one twice)
  const until = rows[rows.length - 1].createdAt;
  const { rows: claimed } = await db.execute(
    sql`update app_settings set value = ${until}, updated_at = now() where key = ${SIGNUPS_KEY} and value = ${since} returning key`
  );
  if (claimed.length === 0) return;

  const admins = await getAdminEmails();
  const customers = rows.filter((r) => !admins.has(r.email));
  if (customers.length === 0) return;
  const base = (await emailBaseUrl());
  const staff = await salesRecipients();
  await Promise.all(
    customers.flatMap((c) => staff.map(async (to) => sendEmail(await newSignupNoticeEmail({ ...c, createdAt: new Date(c.createdAt) }, base, to))))
  );
}

export async function sendOrderPaidEmails(orderId: number) {
  const order = await getOrder(orderId);
  if (!order) return;
  const base = (await emailBaseUrl());
  const staff = await salesRecipients();
  await Promise.all([
    order.email ? orderConfirmationEmail(order, base).then(sendEmail) : null,
    ...staff.map(async (to) => sendEmail(await newOrderNoticeEmail(order, base, to))),
  ]);
}

/** The order confirmation again (from the admin); false if it could not be sent */
export async function resendOrderConfirmation(orderId: number): Promise<boolean> {
  const order = await getOrder(orderId);
  if (!order?.email || !order.paidAt) return false;
  return sendEmail(await orderConfirmationEmail(order, (await emailBaseUrl())));
}

export async function sendOrderShippedEmail(orderId: number) {
  const order = await getOrder(orderId);
  if (!order?.email) return;
  const tracking = order.trackingUrl || (order.trackingNumber ? trackingUrl(order.trackingNumber) : null);
  // The bonus the order gave, if it was credited (the customer is still a member)
  const earned = order.customerId ? (await orderBonusRows(order.id)).find((r) => r.kind === "earn") : undefined;
  const bonus = earned && order.customerId ? { earnedOre: earned.amountOre, balanceOre: await bonusBalance(order.customerId) } : undefined;
  const base = await emailBaseUrl();
  await sendEmail(order.shippingMethod === "pickup" ? await orderReadyForPickupEmail(order, base, bonus) : await orderShippedEmail(order, base, tracking, bonus));
}

export async function sendOrderCancelledEmail(orderId: number) {
  const order = await getOrder(orderId);
  if (!order?.email) return;
  await sendEmail(await orderCancelledEmail(order, (await emailBaseUrl())));
}

export async function sendGiftCardPaidEmails(giftCardId: number) {
  const card = await getGiftCardById(giftCardId);
  if (!card) return;
  const base = (await emailBaseUrl());
  const [staff, bonus] = await Promise.all([salesRecipients(), getBonusCardFor(card.id)]);
  await Promise.all([
    card.buyerEmail ? giftCardEmail(card, base, bonus).then(sendEmail) : null,
    ...staff.map(async (to) => sendEmail(await giftCardNoticeEmail(card, base, to, bonus))),
  ]);
}

// Booking (module booking)

async function bookingEmailData(bookingId: number): Promise<BookingEmail | null> {
  const data = await getBooking(bookingId);
  if (!data) return null;
  const b = data.booking;
  const [member] = await getDb().select({ name: schema.staff.name }).from(schema.staff).where(eq(schema.staff.id, b.staffId));
  return {
    publicId: b.publicId,
    serviceName: b.serviceName,
    staffName: member?.name ?? "",
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    priceOre: b.priceOre,
    payment: b.payment,
    paidOre: b.paidOre,
    giftCardOre: b.giftCardOre,
    customerName: b.customerName,
    customerEmail: b.customerEmail,
    customerPhone: b.customerPhone,
    message: b.message,
    formPath: await formLinkFor(b.id),
  };
}

/** A new booking: the customer gets a confirmation, the clinic a notice when it was booked online */
export async function sendBookingConfirmedEmails(bookingId: number, { notifyClinic = true } = {}) {
  const b = await bookingEmailData(bookingId);
  if (!b) return;
  const [base, rules, staff] = await Promise.all([emailBaseUrl(), getBookingRules(), notifyClinic ? salesRecipients() : Promise.resolve([])]);
  await Promise.all([
    b.customerEmail ? bookingConfirmationEmail(b, base, rules.cancelHours).then(sendEmail) : null,
    ...staff.map(async (to) => sendEmail(await newBookingNoticeEmail(b, base, to))),
  ]);
}

export async function sendBookingMovedEmail(bookingId: number) {
  const b = await bookingEmailData(bookingId);
  if (!b?.customerEmail) return;
  await sendEmail(await bookingMovedEmail(b, await emailBaseUrl()));
}

export async function sendBookingCancelledEmail(bookingId: number, refundOre = 0, { notifyClinic = false } = {}) {
  const b = await bookingEmailData(bookingId);
  if (!b) return;
  const base = await emailBaseUrl();
  // The clinic too when the customer cancelled on the web, as for a new booking (Ryan 2026-11-30)
  const staff = notifyClinic ? await salesRecipients() : [];
  await Promise.all([
    b.customerEmail ? bookingCancelledEmail(b, base, refundOre).then(sendEmail) : null,
    ...staff.map(async (to) => sendEmail(await bookingCancelledNoticeEmail(b, base, to, refundOre))),
  ]);
}

export async function sendBookingReminderEmail(bookingId: number) {
  const b = await bookingEmailData(bookingId);
  if (!b?.customerEmail) return;
  const [base, rules] = await Promise.all([emailBaseUrl(), getBookingRules()]);
  await sendEmail(await bookingReminderEmail(b, base, rules.cancelHours));
}

export async function sendBookingFeeEmail(bookingId: number, feeOre: number, payUrl: string, reason: "no_show" | "late") {
  const b = await bookingEmailData(bookingId);
  if (!b?.customerEmail) return false;
  return sendEmail(await bookingFeeEmail(b, await emailBaseUrl(), feeOre, payUrl, reason));
}
