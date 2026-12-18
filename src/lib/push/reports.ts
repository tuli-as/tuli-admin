import "server-only";
import { and, asc, count, eq, gt, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { salesBetween } from "@/lib/admin/dashboard";
import { addDays, osloParts, osloToUtc } from "@/lib/booking/time";
import type { Tenant } from "@/lib/tenant/registry";
import { pushToAdmins } from "./admin";
import { eveningText, expiringText, morningText, notSentText, periodText, recordText } from "./text";

// The push notifications that come at set times (docs/mobilapp.md, Ryan 2026-11-30), run every hour
// by /api/cron/varsler for each business, in Oslo time:
//
//   every hour  orders paid a day ago and not sent yet (each order once: the hour it turns 24 hours)
//   07          the day's bookings; gift cards that go out in 14 days
//   08 Monday   the week before; the 1st: the month before
//   20          the evening report (sales, visits on the website, bookings) and a record day
//
// Who gets them, and the kinds turned off, is pushToAdmins (src/lib/push/admin.ts). A business
// without phones with the app is skipped at once. The texts have numbers only (src/lib/push/text.ts).

const HOUR_MS = 3_600_000;
const EXPIRES_IN_DAYS = 14;
const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

export interface PushJobResult {
  skipped?: "no phones";
  sent: string[];
}

/** Any phone with notifications at this business: without one there is nothing to do */
async function hasPhones(): Promise<boolean> {
  try {
    const [row] = await getDb().select({ n: count() }).from(schema.appEnheter).where(isNotNull(schema.appEnheter.pushToken));
    return (row?.n ?? 0) > 0;
  } catch {
    // The table is not there yet (migration 0045)
    return false;
  }
}

/** Visits on the business's own website (visit_stats, src/lib/admin/visits.ts) between two Oslo dates */
async function visitsBetween(from: string, to: string): Promise<number> {
  try {
    const { rows } = await getDb().execute<{ n: number }>(sql`SELECT coalesce(sum(visits), 0)::int AS n FROM visit_stats WHERE kind = 'page' AND day BETWEEN ${from}::date AND ${to}::date`);
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

/** The bookings of an Oslo date that are kept, and the first of them */
async function bookingsOn(date: string): Promise<{ count: number; first: Date | null }> {
  const b = schema.bookings;
  const rows = await getDb()
    .select({ startsAt: b.startsAt })
    .from(b)
    .where(and(inArray(b.status, ["confirmed", "completed", "no_show"]), gte(b.startsAt, osloToUtc(date, 0)), lt(b.startsAt, osloToUtc(addDays(date, 1), 0))))
    .orderBy(asc(b.startsAt));
  return { count: rows.length, first: rows[0]?.startsAt ?? null };
}

const dayBounds = (from: string, toInclusive: string) => ({ from: osloToUtc(from, 0), to: osloToUtc(addDays(toInclusive, 1), 0) });

async function salesOn(from: string, toInclusive: string): Promise<number> {
  const b = dayBounds(from, toInclusive);
  return salesBetween(b.from, b.to);
}

/** The best day of sales in the year before today (Oslo days), and on how many days there were sales */
async function bestEarlierDay(today: string): Promise<{ best: number; days: number }> {
  const from = osloToUtc(addDays(today, -365), 0);
  const to = osloToUtc(today, 0);
  const { rows } = await getDb().execute<{ best: number; days: number }>(sql`
    WITH sales AS (
      SELECT (paid_at AT TIME ZONE 'Europe/Oslo')::date AS day, subtotal_ore - discount_ore + shipping_ore AS ore
        FROM orders WHERE paid_at IS NOT NULL AND cancelled_at IS NULL AND paid_at >= ${from} AND paid_at < ${to}
      UNION ALL
      SELECT (paid_at AT TIME ZONE 'Europe/Oslo')::date, amount_ore
        FROM gift_cards WHERE source = 'nett' AND paid_at IS NOT NULL AND status <> 'cancelled' AND paid_at >= ${from} AND paid_at < ${to}
    ), days AS (SELECT day, sum(ore) AS ore FROM sales GROUP BY day HAVING sum(ore) > 0)
    SELECT coalesce(max(ore), 0)::int AS best, count(*)::int AS days FROM days`);
  return { best: Number(rows[0]?.best ?? 0), days: Number(rows[0]?.days ?? 0) };
}

/** Paid orders whose day of waiting ends in this hour */
async function notSent(now: Date): Promise<number[]> {
  const o = schema.orders;
  const rows = await getDb()
    .select({ id: o.id })
    .from(o)
    .where(and(eq(o.status, "paid"), gte(o.paidAt, new Date(now.getTime() - 25 * HOUR_MS)), lt(o.paidAt, new Date(now.getTime() - 24 * HOUR_MS))))
    .orderBy(asc(o.id));
  return rows.map((r) => r.id);
}

/** Active gift cards with money left that go out on that Oslo date */
async function expiringOn(date: string): Promise<{ count: number; balanceOre: number }> {
  const g = schema.giftCards;
  const [row] = await getDb()
    .select({ n: count(), ore: sql<number>`coalesce(sum(${g.balanceOre}), 0)::int` })
    .from(g)
    .where(and(eq(g.status, "active"), gt(g.balanceOre, 0), gte(g.expiresAt, osloToUtc(date, 0)), lt(g.expiresAt, osloToUtc(addDays(date, 1), 0))));
  return { count: row?.n ?? 0, balanceOre: Number(row?.ore ?? 0) };
}

/** The first day of the month before an Oslo date's month, and its last day */
function monthBefore(date: string): { from: string; to: string; name: string } {
  const [y, m] = date.split("-").map(Number);
  const year = m === 1 ? y - 1 : y;
  const month = m === 1 ? 12 : m - 1;
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  return { from, to: addDays(`${y}-${String(m).padStart(2, "0")}-01`, -1), name: MONTHS[month - 1] };
}

/**
 * One business, at one hour. `only` runs one kind at once whatever the hour (a test from the
 * command line, with CRON_SECRET), and `now` is the hour it runs for.
 */
export async function runPushJobs(tenant: Tenant, now = new Date(), only?: string): Promise<PushJobResult> {
  if (!(await hasPhones())) return { skipped: "no phones", sent: [] };
  const { date, minutes, weekday } = osloParts(now);
  const hour = Math.floor(minutes / 60);
  const due = (kind: string, at: boolean) => (only ? only === kind : at);
  const m = tenant.modules;
  const sent: string[] = [];

  if (m.shop && due("ikke-sendt", true)) {
    const ids = await notSent(now);
    if (ids.length) {
      await pushToAdmins("ikke-sendt", notSentText(ids));
      sent.push("ikke-sendt");
    }
  }

  if (m.booking && due("morgen", hour === 7)) {
    const day = await bookingsOn(date);
    if (day.count && day.first) {
      await pushToAdmins("morgen", morningText(day.count, day.first), "passive");
      sent.push("morgen");
    }
  }

  if (m.giftCards && due("gavekort-utloper", hour === 7)) {
    const cards = await expiringOn(addDays(date, EXPIRES_IN_DAYS));
    if (cards.count) {
      await pushToAdmins("gavekort-utloper", expiringText(cards.count, cards.balanceOre, EXPIRES_IN_DAYS), "passive");
      sent.push("gavekort-utloper");
    }
  }

  if (due("uke", hour === 8 && weekday === 1)) {
    const from = addDays(date, -7);
    const to = addDays(date, -1);
    const [salesOre, prevSalesOre, visits, prevVisits] = await Promise.all([salesOn(from, to), salesOn(addDays(from, -7), addDays(to, -7)), visitsBetween(from, to), visitsBetween(addDays(from, -7), addDays(to, -7))]);
    if (salesOre || visits) {
      await pushToAdmins("uke", periodText("Uken som gikk", { salesOre, prevSalesOre, visits, prevVisits }), "passive");
      sent.push("uke");
    }
  }

  if (due("maned", hour === 8 && date.endsWith("-01"))) {
    const month = monthBefore(date);
    const prev = monthBefore(month.from);
    const [salesOre, prevSalesOre, visits, prevVisits] = await Promise.all([salesOn(month.from, month.to), salesOn(prev.from, prev.to), visitsBetween(month.from, month.to), visitsBetween(prev.from, prev.to)]);
    if (salesOre || visits) {
      const label = month.name.charAt(0).toUpperCase() + month.name.slice(1);
      await pushToAdmins("maned", periodText(label, { salesOre, prevSalesOre, visits, prevVisits }), "passive");
      sent.push("maned");
    }
  }

  if (due("kveld", hour === 20) || due("rekord", hour === 20)) {
    const [salesOre, visits, bookings] = await Promise.all([salesOn(date, date), visitsBetween(date, date), m.booking ? bookingsOn(date).then((d) => d.count) : Promise.resolve(null)]);
    if (due("kveld", hour === 20) && (salesOre || visits || bookings)) {
      await pushToAdmins("kveld", eveningText({ salesOre, visits, bookings }), "passive");
      sent.push("kveld");
    }
    // A record only with a year of some history: not on the second day of sales
    if (due("rekord", hour === 20) && salesOre > 0) {
      const earlier = await bestEarlierDay(date);
      if (earlier.days >= 30 && salesOre > earlier.best) {
        await pushToAdmins("rekord", recordText(salesOre));
        sent.push("rekord");
      }
    }
  }
  return { sent };
}
