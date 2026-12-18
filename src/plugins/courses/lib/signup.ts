import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import { courseText } from "@/lib/push/text";
import Stripe from "stripe";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getStripe, isStripeConfigured, isStripeConnected, platformFeeOre } from "@/lib/stripe/config";
import { emailBaseUrl, sendEmail } from "@/lib/email/send";
import { courseEmail, type CourseEmail } from "@/lib/email/templates";
import { salesRecipients } from "@/lib/email/notify";
import { afterForTenant } from "@/lib/tenant/context";
import { claimReminder, firstWaiting, getCourse, getSignup, moveSignup, releaseSeat, takeSeat, expiredHolds, dueReminders, type Course, type CourseSession, type CourseSignup } from "../api/data";
import { bookable, cancelDeadline, canCancel, offerExpiry, seatsOnCourse, startOf, type Kind } from "./rules";

// Signing up for a course, paying, the waitlist, cancelling with the money back, and what runs out
// (docs/kurs.md, Ryan 2026-11-28). Card through Stripe Checkout on the business's account, as bookings;
// a free course (0 kr) is confirmed at once. A seat is held while the participant pays (held), or kept for
// someone from the waitlist (offered); confirmed when paid. A freed seat goes to the first on the waitlist.

const CHECKOUT_MINUTES = 30;
const HOLD_MINUTES = 40;

export type Participant = { userId: string; name: string; email: string; phone: string };

/** The sessions a sign-up covers: its own, or all of a series */
function coveredSessions(course: Course, sessions: CourseSession[], sessionId: number | null) {
  const live = sessions.filter((s) => !s.cancelledAt);
  return seatsOnCourse(course.kind as Kind) ? live : live.filter((s) => s.id === sessionId);
}

function startsAtOf(course: Course, sessions: CourseSession[], sessionId: number | null): Date | null {
  const live = sessions.filter((s) => !s.cancelledAt);
  return startOf(course.kind as Kind, live.find((s) => s.id === sessionId) ?? null, live);
}

/** One of the course e-mails to the participant or the business; never throws */
async function mail(kind: CourseEmail["kind"], signup: CourseSignup, extra: Partial<CourseEmail> = {}, to = signup.customerEmail): Promise<void> {
  if (!to) return;
  try {
    const data = await getCourse(signup.courseId);
    if (!data) return;
    const base = await emailBaseUrl();
    const sessions = coveredSessions(data.course, data.sessions, signup.sessionId);
    const start = startsAtOf(data.course, data.sessions, signup.sessionId);
    await sendEmail(
      await courseEmail(
        {
          kind,
          to,
          courseTitle: signup.courseTitle,
          slug: data.course.slug,
          customerName: signup.customerName,
          sessions,
          location: data.course.location,
          paidOre: signup.paidOre || signup.priceOre,
          cancelUntil: start ? cancelDeadline(start, data.course.cancelHours) : null,
          myUrl: `${base}/konto/kurs`,
          ...extra,
        },
        base,
      ),
    );
  } catch (error) {
    console.error("[kurs] e-mail failed", { kind, signupId: signup.id, error: String(error) });
  }
}

async function confirmed(signup: CourseSignup) {
  // To the phones with the Tuli app (docs/mobilapp.md): that someone signed up, never who or for what
  await pushToAdminsLater("kurs", courseText(signup.courseId));
  await afterForTenant(async () => {
    await mail("bekreftet", signup);
    for (const to of await salesRecipients()) await mail("varsel", signup, {}, to);
  });
}

export type SignUpResult = { url: string } | { waitlist: true } | { error: string };

/** Signs up: a seat if there is one (paid or free), otherwise the waitlist */
export async function signUp(input: { courseId: number; sessionId: number | null; participant: Participant; baseUrl: string; waitlist?: boolean }): Promise<SignUpResult> {
  // Seats not paid for in time go back first, so a seat shows free as soon as it is (the hourly job does the rest)
  for (const held of await expiredHolds()) if (held.courseId === input.courseId) await giveUp(held, "system");
  const data = await getCourse(input.courseId);
  if (!data) return { error: "Fant ikke kurset." };
  const { course, sessions } = data;
  const kind = course.kind as Kind;
  const sessionId = seatsOnCourse(kind) ? null : input.sessionId;
  if (!seatsOnCourse(kind) && !sessions.some((s) => s.id === sessionId && !s.cancelledAt)) return { error: "Velg en dato." };
  if (!bookable(startsAtOf(course, sessions, sessionId), course.published)) return { error: "Påmeldingen er stengt." };
  if (course.priceOre > 0 && !(await isStripeConfigured())) return { error: "Betaling på nett er ikke åpnet ennå." };

  const db = getDb();
  // Once per person on the same course or session
  const mine = await db
    .select({ id: schema.courseSignups.id })
    .from(schema.courseSignups)
    .where(
      and(
        eq(schema.courseSignups.courseId, course.id),
        sessionId ? eq(schema.courseSignups.sessionId, sessionId) : isNull(schema.courseSignups.sessionId),
        eq(schema.courseSignups.customerUserId, input.participant.userId),
        inArray(schema.courseSignups.status, ["confirmed", "waitlist", "offered"]),
      ),
    );
  if (mine.length) return { error: "Du er allerede påmeldt, eller står på ventelisten." };

  const base = {
    courseId: course.id,
    sessionId,
    customerUserId: input.participant.userId,
    customerName: input.participant.name,
    customerEmail: input.participant.email,
    customerPhone: input.participant.phone,
    courseTitle: course.title,
    priceOre: course.priceOre,
    vatRate: course.vatRate,
  };

  if (!(await takeSeat(course, sessionId))) {
    if (!input.waitlist) return { error: "Det er fullt. Du kan sette deg på ventelisten." };
    const [row] = await db.insert(schema.courseSignups).values({ ...base, status: "waitlist" }).returning();
    await afterForTenant(() => mail("venteliste", row));
    return { waitlist: true };
  }

  if (course.priceOre === 0) {
    const [row] = await db.insert(schema.courseSignups).values({ ...base, status: "confirmed", paymentProvider: "gratis", paidAt: new Date() }).returning();
    await confirmed(row);
    return { url: `/konto/kurs?pameldt=${row.publicId}` };
  }

  const [row] = await db
    .insert(schema.courseSignups)
    .values({ ...base, status: "held", holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000) })
    .returning();
  return checkout(row, course, input.baseUrl);
}

/** Stripe Checkout for a held or offered seat */
async function checkout(signup: CourseSignup, course: Course, baseUrl: string): Promise<SignUpResult> {
  try {
    const stripe = await getStripe();
    const feeOre = await platformFeeOre(signup.priceOre);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "nb",
      currency: "nok",
      client_reference_id: `kurs-${signup.id}`,
      metadata: { kind: "course", signupId: String(signup.id) },
      customer_email: signup.customerEmail || undefined,
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
      ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
      line_items: [{ quantity: 1, price_data: { currency: "nok", unit_amount: signup.priceOre, product_data: { name: signup.courseTitle } } }],
      success_url: `${baseUrl}/konto/kurs?pameldt=${signup.publicId}&betaling={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/kurs/${course.slug}?avbrutt=1`,
    });
    await getDb().update(schema.courseSignups).set({ stripeSessionId: session.id }).where(eq(schema.courseSignups.id, signup.id));
    return { url: session.url! };
  } catch (error) {
    console.error("[kurs] could not start Stripe Checkout", { signupId: signup.id, error: String(error) });
    if (signup.status === "held") await giveUp(signup, "system");
    return { error: "Kunne ikke starte betalingen. Prøv igjen om litt." };
  }
}

/** The payment link in an offer e-mail: a fresh Checkout each time, while the offer stands */
export async function payOffer(publicId: string, userId: string, baseUrl: string): Promise<SignUpResult> {
  const { getSignupByPublicId } = await import("../api/data");
  const signup = await getSignupByPublicId(publicId);
  if (!signup || signup.status !== "offered") return { error: "Tilbudet gjelder ikke lenger." };
  if (signup.customerUserId && signup.customerUserId !== userId) return { error: "Logg inn med kontoen du meldte deg på med." };
  if (signup.offerExpiresAt && signup.offerExpiresAt < new Date()) return { error: "Tilbudet har gått ut." };
  const data = await getCourse(signup.courseId);
  if (!data) return { error: "Fant ikke kurset." };
  return checkout(signup, data.course, baseUrl);
}

const intentId = (pi: string | Stripe.PaymentIntent | null) => (typeof pi === "string" ? pi : (pi?.id ?? null));

async function refundStripe(paymentIntent: string | null, amountOre: number, signupId: number) {
  if (!paymentIntent || amountOre <= 0) return;
  try {
    const connected = await isStripeConnected();
    await (await getStripe()).refunds.create({ payment_intent: paymentIntent, amount: amountOre, ...(connected ? { refund_application_fee: true } : {}) });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === "charge_already_refunded") return;
    console.error("[kurs] refund failed", { signupId, error: String(error) });
    throw error;
  }
}

/** checkout.session.completed with kind «course» (src/lib/stripe/checkout.ts) */
export async function markCoursePaid(session: Stripe.Checkout.Session): Promise<boolean> {
  const id = Number(session.metadata?.signupId);
  if (!id || session.payment_status !== "paid") return false;
  const paidOre = session.amount_total ?? 0;
  const pi = intentId(session.payment_intent);
  const row = await moveSignup(id, ["held", "offered"], { status: "confirmed", paidOre, paymentProvider: "stripe", stripePaymentIntentId: pi, paidAt: new Date(), holdExpiresAt: null, offerExpiresAt: null });
  if (row) {
    await confirmed(row);
    return true;
  }
  // Paid after the seat was given up: the money back, once
  const late = await getSignup(id);
  if (late && late.status === "cancelled" && late.refundedOre === 0 && pi) {
    await refundStripe(pi, paidOre, id);
    await getDb().update(schema.courseSignups).set({ paidOre, refundedOre: paidOre, stripePaymentIntentId: pi, status: "refunded", updatedAt: new Date() }).where(eq(schema.courseSignups.id, id));
  }
  return false;
}

/** checkout.session.expired with kind «course»: a held seat is given up (an offer stands until its own deadline) */
export async function releaseCourseCheckout(session: Stripe.Checkout.Session): Promise<void> {
  const signup = await getSignup(Number(session.metadata?.signupId));
  if (signup?.status === "held") await giveUp(signup, "system");
}

/** Gives up a held or offered seat (unpaid): the seat goes to the next on the waitlist */
async function giveUp(signup: CourseSignup, by: string): Promise<void> {
  const row = await moveSignup(signup.id, ["held", "offered"], { status: "cancelled", cancelledAt: new Date(), cancelledBy: by });
  if (!row) return;
  const data = await getCourse(row.courseId);
  if (!data) return;
  await releaseSeat(data.course, row.sessionId);
  await offerNext(row.courseId, row.sessionId);
}

/**
 * The first on the waitlist gets the freed seat, kept for 24 hours (never closer than 2 hours to the
 * start), with an e-mail to pay. A free course confirms at once. Nothing when nobody waits.
 */
export async function offerNext(courseId: number, sessionId: number | null): Promise<void> {
  const data = await getCourse(courseId);
  if (!data) return;
  const start = startsAtOf(data.course, data.sessions, sessionId);
  const until = start ? offerExpiry(start) : null;
  if (!until) return;
  for (;;) {
    const next = await firstWaiting(courseId, sessionId);
    if (!next) return;
    if (!(await takeSeat(data.course, sessionId))) return;
    if (data.course.priceOre === 0) {
      const row = await moveSignup(next.id, ["waitlist"], { status: "confirmed", paymentProvider: "gratis", paidAt: new Date() });
      if (row) return void (await confirmed(row));
    } else {
      const row = await moveSignup(next.id, ["waitlist"], { status: "offered", offerExpiresAt: until });
      if (row) {
        const base = await emailBaseUrl();
        await mail("tilbud", row, { payUrl: `${base}/kurs/betal/${row.publicId}`, offerUntil: until, paidOre: row.priceOre });
        return;
      }
    }
    // Someone else took this one first: the seat back, and try the next
    await releaseSeat(data.course, sessionId);
  }
}

/**
 * Cancels a sign-up. The participant (by «kunde») only before the deadline; the business always. A paid
 * one is refunded; a seat it held goes to the next on the waitlist. Returns the amount refunded, or an error.
 */
export async function cancelSignup(id: number, by: string, opts: { asCustomer?: string; mailKind?: "avmeldt" | "avlyst" } = {}): Promise<{ refundOre: number } | { error: string }> {
  const signup = await getSignup(id);
  if (!signup) return { error: "Fant ikke påmeldingen." };
  if (opts.asCustomer !== undefined && signup.customerUserId !== opts.asCustomer) return { error: "Fant ikke påmeldingen." };
  const data = await getCourse(signup.courseId);
  if (!data) return { error: "Fant ikke kurset." };
  if (signup.status === "waitlist") {
    await moveSignup(id, ["waitlist"], { status: "cancelled", cancelledAt: new Date(), cancelledBy: by });
    return { refundOre: 0 };
  }
  if (signup.status === "held" || signup.status === "offered") {
    await giveUp(signup, by);
    return { refundOre: 0 };
  }
  if (signup.status !== "confirmed") return { error: "Påmeldingen er allerede avsluttet." };
  if (opts.asCustomer !== undefined && !canCancel(startsAtOf(data.course, data.sessions, signup.sessionId), data.course.cancelHours)) {
    return { error: "Fristen for å melde seg av er gått ut. Ta kontakt, så finner vi en løsning." };
  }
  const refundOre = signup.paidOre - signup.refundedOre;
  const row = await moveSignup(id, ["confirmed"], { status: refundOre > 0 ? "refunded" : "cancelled", refundedOre: signup.paidOre, cancelledAt: new Date(), cancelledBy: by });
  if (!row) return { error: "Påmeldingen er allerede avsluttet." };
  if (refundOre > 0 && signup.paymentProvider === "stripe") await refundStripe(signup.stripePaymentIntentId, refundOre, id);
  await releaseSeat(data.course, signup.sessionId);
  await afterForTenant(async () => {
    await mail(opts.mailKind ?? "avmeldt", row, { refundOre });
    await offerNext(signup.courseId, signup.sessionId);
  });
  return { refundOre };
}

/** The business cancels a session (or, with null, the whole course): everyone gets the money back */
export async function cancelCourseSession(courseId: number, sessionId: number | null, by: string): Promise<number> {
  const db = getDb();
  if (sessionId) await db.update(schema.courseSessions).set({ cancelledAt: new Date() }).where(and(eq(schema.courseSessions.id, sessionId), eq(schema.courseSessions.courseId, courseId)));
  else await db.update(schema.courses).set({ published: false, updatedAt: new Date() }).where(eq(schema.courses.id, courseId));
  const rows = await db
    .select()
    .from(schema.courseSignups)
    .where(and(eq(schema.courseSignups.courseId, courseId), sessionId ? eq(schema.courseSignups.sessionId, sessionId) : undefined, inArray(schema.courseSignups.status, ["held", "offered", "confirmed", "waitlist"])));
  // Nobody on the waitlist gets the seats of a cancelled course
  for (const r of rows.filter((r) => r.status === "waitlist")) await moveSignup(r.id, ["waitlist"], { status: "cancelled", cancelledAt: new Date(), cancelledBy: by });
  let n = 0;
  for (const r of rows.filter((r) => r.status !== "waitlist")) {
    const res = await cancelSignup(r.id, by, { mailKind: "avlyst" });
    if (!("error" in res)) n++;
  }
  return n;
}

/** The hourly job (/api/cron/plugin/kurs, src/plugins/courses/jobs.ts): seats that were not paid for in time, and reminders the day before */
export async function runCourseJobs(): Promise<{ expired: number; reminded: number }> {
  let expired = 0;
  for (const s of await expiredHolds()) {
    await giveUp(s, "system");
    expired++;
  }
  let reminded = 0;
  for (const { signup } of await dueReminders()) {
    // Claimed before sending, so two runs never send twice
    const claimed = await claimReminder(signup.id);
    if (claimed) {
      await mail("paminnelse", claimed);
      reminded++;
    }
  }
  return { expired, reminded };
}
