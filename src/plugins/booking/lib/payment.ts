import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import { urgencyForTime } from "@/lib/push/kinds";
import { bookingText } from "@/lib/push/text";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getStripe, isStripeConfigured, isStripeConnected, platformFeeOre } from "@/lib/stripe/config";
import { getGiftCardByCode, normalizeCode, redeemGiftCard, restoreGiftCard, unusableReason } from "@/plugins/giftCards/api";
import { afterForTenant, getTenantId, hasModule } from "@/lib/tenant/context";
import { cancelPayment, capturePayment, createPayment, getPayment, isVippsConfigured, refundPayment, vippsPhone } from "@/lib/vipps";
import { sendBookingConfirmedEmails } from "@/lib/email/notify";
import { createBooking, getBooking, setBookingStatus, type BookingService, type NewBooking } from "./data";
import { getWords } from "@/lib/tenant/get-words";
import { holdsOf, MAX_HOLDS_PER_CUSTOMER } from "./holds";

// Paying for a booking online: card through Stripe Checkout (with the platform fee under Stripe
// Connect), Vipps, and gift cards. The time is held (status "held") while the customer pays; the
// payment makes it "confirmed". A card is charged when booked. Vipps is only reserved when booked,
// and captured when the time is attended or missed (marked in the admin, or by the hourly job), so a
// cancellation within the deadline just releases the reservation. Cancelling a paid booking
// refunds the card or Vipps and puts the gift card back.

/** The Checkout page lives 30 minutes (Stripe's minimum); the hold a little longer, so a payment made at the last minute still finds its time */
const CHECKOUT_MINUTES = 30;
const HOLD_MINUTES = 40;

export type OnlineMethod = "card" | "vipps";

/** How the business can take payment online: card (Stripe) and/or Vipps */
export async function onlineMethods(): Promise<{ card: boolean; vipps: boolean }> {
  const [card, vipps] = await Promise.all([isStripeConfigured(), isVippsConfigured()]);
  return { card, vipps };
}

export async function canPayOnline(): Promise<boolean> {
  const { card, vipps } = await onlineMethods();
  return card || vipps;
}

type Customer = NewBooking["customer"] & { userId: string };

export type StartResult = { url: string } | { error: string };

/** Holds the time, takes what a gift card covers, and sends the customer to Stripe for the rest */
export async function startOnlineBooking(input: {
  service: BookingService;
  staffId: number | null;
  start: Date;
  customer: Customer;
  giftCardCode?: string;
  baseUrl: string;
  /** Card (Stripe Checkout) or Vipps for what the gift card does not cover */
  method?: OnlineMethod;
}): Promise<StartResult> {
  const { service } = input;
  const method: OnlineMethod = input.method ?? "card";
  let giftCard: { code: string; amountOre: number } | null = null;
  if (input.giftCardCode) {
    if (!(await hasModule("giftCards"))) return { error: "Gavekort kan ikke brukes her." };
    const card = await getGiftCardByCode(await normalizeCode(input.giftCardCode));
    const reason = unusableReason(card);
    if (reason || !card) return { error: reason ?? "Fant ikke gavekortet." };
    giftCard = { code: card.code, amountOre: Math.min(card.balanceOre, service.priceOre) };
  }
  const restOre = service.priceOre - (giftCard?.amountOre ?? 0);
  const methods = await onlineMethods();
  if (restOre > 0 && !methods[method]) return { error: `Betaling på nett er ikke tilgjengelig akkurat nå. Velg å betale ${(await getWords()).atPlace}.` };

  const created = await createBooking({
    service,
    staffId: input.staffId,
    start: input.start,
    customer: input.customer,
    payment: "online",
    status: "held",
    holdMinutes: HOLD_MINUTES,
    source: "nett",
  });
  if ("error" in created) return created;
  const { id, publicId } = created.booking;
  // Counted after this one is in, so the same customer cannot get past the limit with many at once
  if ((await holdsOf(input.customer.userId)) > MAX_HOLDS_PER_CUSTOMER) {
    await setBookingStatus(id, "cancelled", "system");
    return { error: "Du har allerede timer som venter på betaling. Fullfør eller avbryt betalingen der, eller prøv igjen om noen minutter." };
  }
  if (giftCard) {
    await getDb().update(schema.bookings).set({ giftCardCode: giftCard.code, giftCardOre: giftCard.amountOre }).where(eq(schema.bookings.id, id));
  }

  // The gift card covers it all: take it now and confirm
  if (restOre === 0) {
    const taken = await takeGiftCard(id);
    if (!taken) {
      await setBookingStatus(id, "cancelled", "system");
      return { error: "Gavekortet har ikke nok saldo lenger. Prøv igjen." };
    }
    await confirm(id, { paymentProvider: "giftcard" });
    await afterForTenant(() => sendBookingConfirmedEmails(id));
    return { url: `/konto/timer?bestilt=${publicId}` };
  }

  if (method === "vipps") return startVippsBooking(id, publicId, restOre, input.customer.phone, service.name, input.start, input.baseUrl);

  try {
    const stripe = await getStripe();
    const feeOre = await platformFeeOre(restOre);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "nb",
      currency: "nok",
      client_reference_id: `time-${id}`,
      metadata: { kind: "booking", bookingId: String(id) },
      customer_email: input.customer.email || undefined,
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
      ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "nok",
            unit_amount: restOre,
            product_data: { name: service.name, description: giftCard ? `Gavekort ${giftCard.code}: −${giftCard.amountOre / 100} kr` : undefined },
          },
        },
      ],
      success_url: `${input.baseUrl}/konto/timer?bestilt=${publicId}&betaling={CHECKOUT_SESSION_ID}`,
      cancel_url: `${input.baseUrl}/api/booking/avbrutt?id=${publicId}`,
    });
    await getDb().update(schema.bookings).set({ stripeSessionId: session.id }).where(eq(schema.bookings.id, id));
    return { url: session.url! };
  } catch (error) {
    console.error("[booking] could not start Stripe Checkout", { bookingId: id, error: String(error) });
    await setBookingStatus(id, "cancelled", "system");
    return { error: `Kunne ikke starte betalingen. Prøv igjen, eller velg å betale ${(await getWords()).atPlace}.` };
  }
}

/** Takes the booking's gift card amount off the card; false when the balance is no longer there */
async function takeGiftCard(bookingId: number): Promise<boolean> {
  const data = await getBooking(bookingId);
  const b = data?.booking;
  if (!b || !b.giftCardCode || b.giftCardOre <= 0) return true;
  const card = await getGiftCardByCode(b.giftCardCode);
  const taken = card ? await redeemGiftCard(card.id, b.giftCardOre, { place: "klinikk", bookingId, note: `Time ${bookingId}, betalt på nett` }) : 0;
  if (taken < b.giftCardOre) {
    if (card && taken > 0) await restoreGiftCard(card.id, taken, `Time ${bookingId}: ikke nok saldo`);
    return false;
  }
  return true;
}

async function confirm(bookingId: number, values: { paymentProvider: string; paidOre?: number; stripePaymentIntentId?: string | null }) {
  const rows = await getDb()
    .update(schema.bookings)
    .set({ status: "confirmed", holdExpiresAt: null, updatedAt: new Date(), ...values })
    .where(and(eq(schema.bookings.id, bookingId), eq(schema.bookings.status, "held")))
    .returning({ id: schema.bookings.id, startsAt: schema.bookings.startsAt });
  // To the phones with the Tuli app (docs/mobilapp.md): the time only, never the service or the customer
  if (rows.length) await pushToAdminsLater("time", bookingText(rows[0].id, rows[0].startsAt), urgencyForTime(rows[0].startsAt, 3));
  return rows.length > 0;
}

const intentId = (pi: string | Stripe.PaymentIntent | null) => (typeof pi === "string" ? pi : (pi?.id ?? null));

/**
 * A paid Checkout for a booking (from the webhook or the customer's return to Mine timer). Confirms
 * the held time once. If the hold ran out and the time was given away, the payment is refunded.
 */
export async function markBookingPaid(session: Stripe.Checkout.Session): Promise<boolean> {
  const bookingId = Number(session.metadata?.bookingId);
  if (!bookingId || session.payment_status !== "paid") return false;
  const data = await getBooking(bookingId);
  if (!data) return false;
  const b = data.booking;
  const paidOre = session.amount_total ?? 0;
  const paymentIntent = intentId(session.payment_intent);

  if (b.status === "held") {
    if (!(await takeGiftCard(bookingId))) {
      // The card was used elsewhere in the meantime: give the money back rather than confirm a booking that is not paid in full
      await refundStripe(paymentIntent, paidOre, bookingId);
      await setBookingStatus(bookingId, "cancelled", "system");
      return false;
    }
    const newly = await confirm(bookingId, { paymentProvider: "stripe", paidOre, stripePaymentIntentId: paymentIntent });
    if (newly) await afterForTenant(() => sendBookingConfirmedEmails(bookingId));
    return newly;
  }
  // Paid after the hold ran out or the booking was cancelled: refund once
  if (b.status === "cancelled" && b.paidOre === 0 && b.refundedOre === 0 && paymentIntent) {
    await refundStripe(paymentIntent, paidOre, bookingId);
    await getDb().update(schema.bookings).set({ refundedOre: paidOre, stripePaymentIntentId: paymentIntent }).where(eq(schema.bookings.id, bookingId));
  }
  return false;
}

async function refundStripe(paymentIntent: string | null, amountOre: number, bookingId: number) {
  if (!paymentIntent || amountOre <= 0) return;
  try {
    // Under Stripe Connect, Tuli's fee goes back too, so the business is not charged for a refund.
    // Stripe refuses the flag for a payment on the business's own key (no Connect).
    const connected = await isStripeConnected();
    await (await getStripe()).refunds.create({ payment_intent: paymentIntent, amount: amountOre, ...(connected ? { refund_application_fee: true } : {}) });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === "charge_already_refunded") return;
    console.error("[booking] refund failed", { bookingId, error: String(error) });
    throw error;
  }
}

// ---- Vipps ----

const fullTime = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

/** Reserves the rest in Vipps and sends the customer to Vipps; back on Mine timer the payment is checked */
async function startVippsBooking(id: number, publicId: string, restOre: number, phone: string, serviceName: string, start: Date, baseUrl: string): Promise<StartResult> {
  // a–z, 0–9 and dashes, 8–64 long: "linde-t12-ab12cd34" (t for time; the shop uses "linde-12-…", the register "linde-k12-…")
  const reference = `${await getTenantId()}-t${id}-${randomUUID().slice(0, 8)}`;
  try {
    await getDb().update(schema.bookings).set({ vippsReference: reference, paymentProvider: "vipps" }).where(eq(schema.bookings.id, id));
    const { redirectUrl } = await createPayment({
      reference,
      amountOre: restOre,
      description: `${serviceName}, ${fullTime.format(start)}`,
      returnUrl: `${baseUrl}/konto/timer?bestilt=${publicId}&vipps=1`,
      // The customer gave the number when booking, so Vipps need not share the profile
      phone: vippsPhone(phone),
    });
    return { url: redirectUrl };
  } catch (error) {
    console.error("[booking] could not start Vipps", { bookingId: id, error: String(error) });
    await setBookingStatus(id, "cancelled", "system");
    return { error: `Kunne ikke starte Vipps. Prøv igjen, betal med kort, eller velg å betale ${(await getWords()).atPlace}.` };
  }
}

/**
 * Asks Vipps how a booking's payment went (the return to Mine timer, the webhook and the hourly
 * job all end here). Reserved: the held time is confirmed. Given up: the held time is freed. A
 * reservation for a time that was given away in the meantime is released.
 */
export async function syncBookingVipps(reference: string): Promise<"confirmed" | "cancelled" | "pending"> {
  const [b] = await getDb().select().from(schema.bookings).where(eq(schema.bookings.vippsReference, reference));
  if (!b) return "pending";
  const payment = await getPayment(reference);
  if (payment.state === "AUTHORIZED") {
    const { aggregate } = payment;
    const reservedOre = aggregate.authorizedAmount.value - aggregate.cancelledAmount.value;
    if (b.status === "held") {
      if (!(await takeGiftCard(b.id))) {
        await cancelPayment(reference).catch(() => null);
        await setBookingStatus(b.id, "cancelled", "system");
        return "cancelled";
      }
      const newly = await confirm(b.id, { paymentProvider: "vipps", paidOre: reservedOre });
      if (newly) await afterForTenant(() => sendBookingConfirmedEmails(b.id));
      return "confirmed";
    }
    // Reserved after the hold ran out or the booking was cancelled: let the reservation go
    if (b.status === "cancelled" && aggregate.capturedAmount.value === 0 && reservedOre > 0) {
      await cancelPayment(reference).catch((error) => console.error("[booking] could not release Vipps", { bookingId: b.id, error: String(error) }));
      return "cancelled";
    }
    return b.status === "cancelled" ? "cancelled" : "confirmed";
  }
  if (payment.state === "ABORTED" || payment.state === "EXPIRED" || payment.state === "TERMINATED") {
    if (b.status === "held") await setBookingStatus(b.id, "cancelled", "system");
    return "cancelled";
  }
  return b.status === "held" ? "pending" : b.status === "cancelled" ? "cancelled" : "confirmed";
}

/** Takes the reserved Vipps amount: when the time is attended or missed (a missed time is not refunded) */
export async function captureBookingVipps(bookingId: number): Promise<void> {
  const data = await getBooking(bookingId);
  const b = data?.booking;
  if (!b || b.paymentProvider !== "vipps" || !b.vippsReference) return;
  if (b.status !== "completed" && b.status !== "no_show") return;
  const due = b.paidOre - b.refundedOre - b.vippsCapturedOre;
  if (due <= 0) return;
  const { aggregate } = await getPayment(b.vippsReference);
  const left = aggregate.authorizedAmount.value - aggregate.capturedAmount.value - aggregate.cancelledAmount.value;
  const amount = Math.min(due, left);
  if (amount > 0) await capturePayment(b.vippsReference, amount);
  await getDb()
    .update(schema.bookings)
    .set({ vippsCapturedOre: aggregate.capturedAmount.value + Math.max(amount, 0), updatedAt: new Date() })
    .where(eq(schema.bookings.id, bookingId));
}

/** The hourly job: capture Vipps for times attended or missed (the admin, the register and completePast mark them) */
export async function captureDueVipps(): Promise<number> {
  const due = await getDb()
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.paymentProvider, "vipps"),
        inArray(schema.bookings.status, ["completed", "no_show"]),
        gt(schema.bookings.paidOre, sql`${schema.bookings.refundedOre} + ${schema.bookings.vippsCapturedOre}`)
      )
    );
  let n = 0;
  for (const { id } of due) {
    try {
      await captureBookingVipps(id);
      n++;
    } catch (error) {
      console.error("[booking] Vipps capture failed", { bookingId: id, error: String(error) });
    }
  }
  return n;
}

/** Held Vipps bookings whose hold ran out: ask Vipps once more (paid at the last minute?), else release */
export async function settleExpiredVippsHolds(): Promise<void> {
  const held = await getDb()
    .select({ reference: schema.bookings.vippsReference })
    .from(schema.bookings)
    .where(and(eq(schema.bookings.status, "held"), isNotNull(schema.bookings.vippsReference), lt(schema.bookings.holdExpiresAt, new Date())));
  for (const { reference } of held) {
    try {
      const state = await syncBookingVipps(reference!);
      if (state === "pending") await cancelPayment(reference!).catch(() => null);
    } catch (error) {
      console.error("[booking] Vipps hold check failed", { reference, error: String(error) });
    }
  }
}

/** Gives back a Vipps payment on cancellation: releases what is only reserved, refunds what was captured */
async function giveBackVipps(b: { id: number; vippsReference: string | null; status: string; vippsCapturedOre: number; refundedOre: number }): Promise<void> {
  if (!b.vippsReference) return;
  try {
    const { aggregate, state } = await getPayment(b.vippsReference);
    const captured = aggregate.capturedAmount.value - aggregate.refundedAmount.value;
    if (captured > 0) await refundPayment(b.vippsReference, captured);
    else if (state === "AUTHORIZED" || state === "CREATED") await cancelPayment(b.vippsReference);
  } catch (error) {
    console.error("[booking] could not give back Vipps", { bookingId: b.id, error: String(error) });
    throw error;
  }
}

/** A held booking the customer walked away from (back from Stripe without paying): free the time now */
export async function abandonHeldBooking(bookingId: number) {
  const data = await getBooking(bookingId);
  const b = data?.booking;
  if (!b || b.status !== "held") return;
  if (b.stripeSessionId) {
    try {
      await (await getStripe()).checkout.sessions.expire(b.stripeSessionId);
    } catch {
      // Already expired or completed; the webhook or markBookingPaid takes it from here
      return;
    }
  }
  await setBookingStatus(bookingId, "cancelled", "system");
}

/**
 * Cancels a booking and gives back what was paid online: the card payment is refunded and the gift
 * card amount put back. Returns what goes back to the customer, in øre.
 */
export async function cancelWithRefund(bookingId: number, by: string): Promise<number> {
  const data = await getBooking(bookingId);
  const b = data?.booking;
  if (!b || (b.status !== "confirmed" && b.status !== "held")) return 0;
  // Cancelled first, and only by one call: two at once (two clicks, the customer and the admin) would otherwise
  // both give back the card payment and the gift card (sikkerhetsgjennomgangen 2026-12-16)
  const now = new Date();
  const claimed = await getDb()
    .update(schema.bookings)
    .set({ status: "cancelled", cancelledAt: now, cancelledBy: by, updatedAt: now })
    .where(and(eq(schema.bookings.id, bookingId), eq(schema.bookings.status, b.status)))
    .returning({ id: schema.bookings.id });
  if (claimed.length === 0) return 0;
  const cardOre = b.paidOre - b.refundedOre;
  try {
    // Still on Stripe's payment page: close it so it cannot be paid any more
    if (b.status === "held" && b.stripeSessionId) {
      await (await getStripe()).checkout.sessions.expire(b.stripeSessionId).catch(() => null);
    }
    if (b.paymentProvider === "vipps" || (b.status === "held" && b.vippsReference)) await giveBackVipps(b);
    else if (cardOre > 0) await refundStripe(b.stripePaymentIntentId, cardOre, bookingId);
  } catch (error) {
    // The money did not go back: the booking is as before, so it can be tried again
    await getDb()
      .update(schema.bookings)
      .set({ status: b.status, cancelledAt: null, cancelledBy: "", updatedAt: new Date() })
      .where(and(eq(schema.bookings.id, bookingId), eq(schema.bookings.status, "cancelled")));
    throw error;
  }
  let giftOre = 0;
  if (b.giftCardOre > 0 && b.status === "confirmed") {
    const card = await getGiftCardByCode(b.giftCardCode);
    if (card) {
      await restoreGiftCard(card.id, b.giftCardOre, `Time ${bookingId} avbestilt`);
      giftOre = b.giftCardOre;
    }
  }
  await getDb()
    .update(schema.bookings)
    .set({ refundedOre: b.refundedOre + Math.max(cardOre, 0) })
    .where(eq(schema.bookings.id, bookingId));
  return Math.max(cardOre, 0) + giftOre;
}

/** Stripe says the Checkout expired or failed: the held time is free again */
export async function releaseHeldBooking(bookingId: number) {
  const data = await getBooking(bookingId);
  if (data?.booking.status === "held") await setBookingStatus(bookingId, "cancelled", "system");
}

// Fee for not showing up or cancelling too late. The admin sends it; the e-mail links to
// /bestill/gebyr, which makes a fresh Checkout each time, so the link never runs out.

/** Sets the fee on the booking and e-mails the customer the payment link; returns an error text or null */
export async function sendBookingFee(bookingId: number, feeOre: number, baseUrl: string): Promise<string | null> {
  const data = await getBooking(bookingId);
  const b = data?.booking;
  if (!b) return "Fant ikke timen.";
  const { getBookingRules } = await import("./settings");
  const { feeReason } = await import("./rules");
  const reason = feeReason(b, (await getBookingRules()).cancelHours);
  if (!reason) return "Gebyr kan bare sendes når kunden ikke møtte, eller timen ble avbestilt etter fristen.";
  if (b.feePaidAt) return "Gebyret er allerede betalt.";
  if (!b.customerEmail) return "Timen har ingen e-postadresse å sende til.";
  if (feeOre <= 0) return "Sett et gebyr under Oppsett → Regler først.";
  if (!(await canPayOnline())) return "Betaling på nett er ikke satt opp, så gebyret kan ikke sendes som lenke.";
  await getDb().update(schema.bookings).set({ feeOre, updatedAt: new Date() }).where(eq(schema.bookings.id, bookingId));
  const { sendBookingFeeEmail } = await import("@/lib/email/notify");
  const sent = await sendBookingFeeEmail(bookingId, feeOre, `${baseUrl}/bestill/gebyr?id=${b.publicId}`, reason);
  return sent ? null : "Gebyret er satt, men e-posten kunne ikke sendes.";
}

/** A Checkout for the fee; null when there is nothing to pay */
export async function startFeeCheckout(publicId: string, baseUrl: string): Promise<string | null> {
  const { getBookingByPublicId } = await import("./data");
  const b = await getBookingByPublicId(publicId);
  if (!b || b.feeOre <= 0 || b.feePaidAt) return null;
  const stripe = await getStripe();
  const feeOre = await platformFeeOre(b.feeOre);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    locale: "nb",
    currency: "nok",
    client_reference_id: `gebyr-${b.id}`,
    metadata: { kind: "booking_fee", bookingId: String(b.id) },
    customer_email: b.customerEmail || undefined,
    ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
    line_items: [{ quantity: 1, price_data: { currency: "nok", unit_amount: b.feeOre, product_data: { name: `Gebyr: ${b.serviceName}` } } }],
    success_url: `${baseUrl}/bestill/gebyr?id=${b.publicId}&betaling={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/bestill/gebyr?id=${b.publicId}`,
  });
  await getDb().update(schema.bookings).set({ feeSessionId: session.id }).where(eq(schema.bookings.id, b.id));
  return session.url;
}

export async function markFeePaid(session: Stripe.Checkout.Session): Promise<boolean> {
  const bookingId = Number(session.metadata?.bookingId);
  if (!bookingId || session.payment_status !== "paid") return false;
  const rows = await getDb()
    .update(schema.bookings)
    .set({ feePaidAt: new Date(), feeSessionId: session.id, updatedAt: new Date() })
    .where(and(eq(schema.bookings.id, bookingId), isNull(schema.bookings.feePaidAt)))
    .returning({ id: schema.bookings.id });
  return rows.length > 0;
}
