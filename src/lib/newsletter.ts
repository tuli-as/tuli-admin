import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { tenantSecret } from "@/lib/tenant/context";
import { listAllCustomers } from "@/lib/admin/customers";
import { emailBaseUrl, sendBatch } from "@/lib/email/send";
import { newsletterEmail } from "@/lib/email/templates";
import { getSetting, setSetting } from "@/lib/settings";

// Newsletters to the customer club. Sent in daily batches through Resend: the free plan allows
// 100 e-mails a day, shared with order e-mails, so a batch is NEWSLETTER_DAILY_LIMIT (default 70).
// The first batch goes out when "Send" is pressed, the rest by the daily cron job
// (/api/cron/daglig, `daily` i src/plugins/newsletter/jobs.ts). Everyone gets a link to unsubscribe, and Gmail/Outlook a one-click one.

export type Newsletter = typeof schema.newsletters.$inferSelect;

export const dailyLimit = async () => Math.max(1, Math.min(100, Number(await tenantSecret("NEWSLETTER_DAILY_LIMIT")) || 70));

// Unsubscribe links: the e-mail plus a signature, so nobody can unsubscribe someone else

async function secret(): Promise<string> {
  const s = (await tenantSecret("NEWSLETTER_SECRET")) || (await tenantSecret("NEON_AUTH_COOKIE_SECRET"));
  if (!s) throw new Error("NEWSLETTER_SECRET is not set");
  return s;
}

export async function unsubscribeToken(email: string): Promise<string> {
  return createHmac("sha256", await secret()).update(`unsubscribe:${email.trim().toLowerCase()}`).digest("base64url").slice(0, 32);
}

export async function isValidUnsubscribe(email: string, token: string): Promise<boolean> {
  const expected = Buffer.from(await unsubscribeToken(email));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function unsubscribeUrls(email: string, baseUrl?: string) {
  const base = baseUrl ?? (await (await emailBaseUrl()));
  const query = `e=${encodeURIComponent(email)}&t=${await unsubscribeToken(email)}`;
  return { page: `${base}/nyhetsbrev/avmeld?${query}`, oneClick: `${base}/api/nyhetsbrev/avmeld?${query}` };
}

// Confirming a sign-up (double opt-in, sikkerhetsgjennomgangen 2026-12-16): the sign-up section on the website sends
// a link, and the address is put on the list only when the link is opened and the button pressed. Nobody can then sign
// up someone else, or put back someone who has unsubscribed. The link carries the address, where it was signed up and
// when it runs out, signed like the unsubscribe links, so nothing is stored before it is confirmed.

export const CONFIRM_DAYS = 7;
/** Confirmation e-mails per business per day, and one per address per day, so the form cannot be used to send e-mail to others */
export const CONFIRM_PER_DAY = 40;

const clean = (email: string) => email.trim().toLowerCase();

async function confirmToken(email: string, source: string, expires: number): Promise<string> {
  return createHmac("sha256", await secret()).update(`confirm:${clean(email)}:${source}:${expires}`).digest("base64url").slice(0, 32);
}

export async function confirmUrl(email: string, source: string, baseUrl?: string, now = Date.now()): Promise<string> {
  const base = baseUrl ?? (await emailBaseUrl());
  const expires = Math.floor(now / 1000) + CONFIRM_DAYS * 24 * 60 * 60;
  const q = new URLSearchParams({ e: clean(email), k: source, x: String(expires), t: await confirmToken(email, source, expires) });
  return `${base}/nyhetsbrev/bekreft?${q}`;
}

/** The address and source in a confirmation link, or null when it is not ours or has run out */
export async function readConfirm(q: { e?: string; k?: string; x?: string; t?: string }, now = Date.now()): Promise<{ email: string; source: string } | null> {
  const { e = "", k = "", x = "", t = "" } = q;
  const expires = Number(x);
  if (!isEmail(e) || !k || !Number.isInteger(expires) || expires * 1000 < now) return null;
  const want = Buffer.from(await confirmToken(e, k, expires));
  const given = Buffer.from(t);
  if (want.length !== given.length || !timingSafeEqual(want, given)) return null;
  return { email: clean(e), source: k.slice(0, 40) };
}

/** Whether the address is on the list now */
export async function isSubscribed(email: string): Promise<boolean> {
  const s = schema.newsletterSubscribers;
  const [row] = await getDb().select({ unsubscribedAt: s.unsubscribedAt }).from(s).where(eq(s.email, clean(email)));
  return Boolean(row && !row.unsubscribedAt);
}

const SLOT_KEY = "nyhetsbrev:bekreftelser";
const osloDay = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(now);
const addressHash = (email: string) => createHash("sha256").update(`nyhetsbrev:${clean(email)}`).digest("base64url").slice(0, 16);

async function confirmDay(now: Date): Promise<{ d: string; h: string[] }> {
  const today = osloDay(now);
  try {
    const saved = JSON.parse((await getSetting(SLOT_KEY)) ?? "null") as { d: string; h: string[] } | null;
    if (saved?.d === today && Array.isArray(saved.h)) return saved;
  } catch {
    // An unreadable value starts the day again
  }
  return { d: today, h: [] };
}

/**
 * Room for one more confirmation e-mail today: «sent» when this address already got one today, «full» when the business
 * has sent CONFIRM_PER_DAY. One row in app_settings, with today's date and a hash of each address that got one.
 */
export async function confirmSlot(email: string, now = new Date()): Promise<"ok" | "sent" | "full"> {
  const day = await confirmDay(now);
  if (day.h.includes(addressHash(email))) return "sent";
  return day.h.length >= CONFIRM_PER_DAY ? "full" : "ok";
}

/** After the confirmation e-mail is sent */
export async function markConfirmSent(email: string, now = new Date()): Promise<void> {
  const day = await confirmDay(now);
  const hash = addressHash(email);
  if (!day.h.includes(hash)) await setSetting(SLOT_KEY, JSON.stringify({ d: day.d, h: [...day.h, hash] }));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (value: string) => EMAIL.test(value) && value.length <= 200;

/**
 * Puts someone on the newsletter without joining the club, or back on after unsubscribing. Only after they confirmed
 * with the link in the e-mail (the sign-up section on the website, Ryan 2026-11-26). False: already on it.
 */
export async function subscribe(email: string, source: string, name = ""): Promise<boolean> {
  const e = email.trim().toLowerCase();
  const s = schema.newsletterSubscribers;
  const [existing] = await getDb().select().from(s).where(eq(s.email, e));
  if (existing && !existing.unsubscribedAt) return false;
  await getDb()
    .insert(s)
    .values({ email: e, name: name.trim().slice(0, 120), source })
    .onConflictDoUpdate({ target: s.email, set: { subscribedAt: new Date(), unsubscribedAt: null, source, ...(name.trim() ? { name: name.trim().slice(0, 120) } : {}) } });
  return true;
}

/** Takes someone off the newsletter: leaves the club (also SMS), off the sign-up list, and is skipped in batches not yet sent */
export async function unsubscribe(email: string) {
  const db = getDb();
  const e = email.trim().toLowerCase();
  const now = new Date();
  await Promise.all([
    db
      .update(schema.newsletterSubscribers)
      .set({ unsubscribedAt: now })
      .where(and(eq(schema.newsletterSubscribers.email, e), isNull(schema.newsletterSubscribers.unsubscribedAt))),
    db
      .update(schema.clubMembers)
      .set({ leftAt: now, smsConsentAt: null })
      .where(and(sql`lower(${schema.clubMembers.email}) = ${e}`, sql`${schema.clubMembers.leftAt} is null`)),
    db.update(schema.legacyCustomers).set({ acceptsMarketing: false }).where(eq(schema.legacyCustomers.email, e)),
    db
      .update(schema.newsletterRecipients)
      .set({ status: "skipped" })
      .where(and(eq(schema.newsletterRecipients.email, e), eq(schema.newsletterRecipients.status, "pending"))),
  ]);
}

/**
 * Who gets newsletters: club members (members here, and newsletter subscribers from the old shop), and
 * those who signed up for the newsletter alone (Ryan 2026-11-26)
 */
export async function newsletterAudience(): Promise<{ email: string; name: string }[]> {
  const [customers, signedUp] = await Promise.all([
    listAllCustomers(),
    getDb()
      .select({ email: schema.newsletterSubscribers.email, name: schema.newsletterSubscribers.name })
      .from(schema.newsletterSubscribers)
      .where(isNull(schema.newsletterSubscribers.unsubscribedAt)),
  ]);
  const seen = new Set<string>();
  return [
    ...customers.filter((c) => c.member && c.email).map((c) => ({ email: c.email.trim().toLowerCase(), name: c.name })),
    ...signedUp.map((s) => ({ email: s.email.trim().toLowerCase(), name: s.name })),
  ].filter((c) => !seen.has(c.email) && seen.add(c.email));
}

export async function listNewsletters(): Promise<(Newsletter & { total: number; sent: number; failed: number })[]> {
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db.select().from(schema.newsletters).orderBy(sql`${schema.newsletters.createdAt} desc`),
    db
      .select({
        id: schema.newsletterRecipients.newsletterId,
        total: sql<number>`count(*) filter (where ${schema.newsletterRecipients.status} <> 'skipped')::int`,
        sent: sql<number>`count(*) filter (where ${schema.newsletterRecipients.status} = 'sent')::int`,
        failed: sql<number>`count(*) filter (where ${schema.newsletterRecipients.status} = 'failed')::int`,
      })
      .from(schema.newsletterRecipients)
      .groupBy(schema.newsletterRecipients.newsletterId),
  ]);
  const byId = new Map(counts.map((c) => [c.id, c]));
  return rows.map((r) => ({ ...r, total: byId.get(r.id)?.total ?? 0, sent: byId.get(r.id)?.sent ?? 0, failed: byId.get(r.id)?.failed ?? 0 }));
}

export async function getNewsletter(id: number) {
  return (await listNewsletters()).find((n) => n.id === id) ?? null;
}

/** "Send": lists everyone who should get it. Returns how many. */
export async function startNewsletter(id: number): Promise<number> {
  const db = getDb();
  const audience = await newsletterAudience();
  if (audience.length) {
    await db
      .insert(schema.newsletterRecipients)
      .values(audience.map((a) => ({ newsletterId: id, email: a.email, name: a.name })))
      .onConflictDoNothing();
  }
  await db
    .update(schema.newsletters)
    .set({ status: "sending", startedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.newsletters.id, id), eq(schema.newsletters.status, "draft")));
  return audience.length;
}

export interface BatchReport {
  sent: number;
  error?: string;
}

/** Sends the next batch of newsletters still pending (oldest newsletter first) */
export async function sendNextBatch(batchSize?: number): Promise<BatchReport> {
  const limit = batchSize ?? (await dailyLimit());
  const db = getDb();
  const base = (await emailBaseUrl());
  let sent = 0;
  const sending = await db.select().from(schema.newsletters).where(eq(schema.newsletters.status, "sending")).orderBy(asc(schema.newsletters.startedAt));

  for (const n of sending) {
    if (sent >= limit) break;
    // Someone who left the club since "Send" was pressed is skipped
    const members = new Set((await newsletterAudience()).map((a) => a.email));
    const pending = await db
      .select()
      .from(schema.newsletterRecipients)
      .where(and(eq(schema.newsletterRecipients.newsletterId, n.id), eq(schema.newsletterRecipients.status, "pending")))
      .orderBy(asc(schema.newsletterRecipients.email))
      .limit(limit - sent);
    const gone = pending.filter((r) => !members.has(r.email));
    const batch = pending.filter((r) => members.has(r.email));

    for (const r of gone) {
      await db
        .update(schema.newsletterRecipients)
        .set({ status: "skipped" })
        .where(and(eq(schema.newsletterRecipients.newsletterId, n.id), eq(schema.newsletterRecipients.email, r.email)));
    }

    if (batch.length) {
      const emails = await Promise.all(batch.map(async (r) => await newsletterEmail(n, base, r.email, await unsubscribeUrls(r.email, base))));
      const result = await sendBatch(emails);
      if (!result.ok) {
        // Over the limit: the rest stays pending for tomorrow. Other errors are recorded too, but
        // also stay pending, so a temporary problem does not lose anyone.
        return { sent, error: result.quota ? "Dagens grense hos Resend er nådd. Resten sendes i morgen." : result.error };
      }
      const now = new Date();
      await db
        .update(schema.newsletterRecipients)
        .set({ status: "sent", sentAt: now })
        .where(
          and(
            eq(schema.newsletterRecipients.newsletterId, n.id),
            sql`${schema.newsletterRecipients.email} in (${sql.join(batch.map((r) => sql`${r.email}`), sql`, `)})`
          )
        );
      sent += batch.length;
    }

    const [{ left }] = await db
      .select({ left: sql<number>`count(*)::int` })
      .from(schema.newsletterRecipients)
      .where(and(eq(schema.newsletterRecipients.newsletterId, n.id), eq(schema.newsletterRecipients.status, "pending")));
    if (left === 0) {
      await db.update(schema.newsletters).set({ status: "sent", finishedAt: new Date() }).where(eq(schema.newsletters.id, n.id));
    }
  }
  return { sent };
}

/** The newsletter as one recipient would get it, e.g. for a test or the preview */
export async function renderNewsletter(n: Newsletter, to: string) {
  return await newsletterEmail(n, await emailBaseUrl(), to, await unsubscribeUrls(to));
}

/** Club members who said yes to offers by SMS (for when SMS is switched on) */
export async function countSmsSubscribers(): Promise<number> {
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.clubMembers)
    .where(and(sql`${schema.clubMembers.leftAt} is null`, sql`${schema.clubMembers.smsConsentAt} is not null`));
  return n;
}
