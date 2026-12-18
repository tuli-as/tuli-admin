import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Summary statistics for one business, read from its own database. Used by the platform API for
// tuli.no/admin (src/app/api/platform/stats) and by the platform's own panel (app.tuli.no/drift).
// Only sums and counts, and product and service names: never single orders, customers' names,
// e-mail addresses or addresses. Run inside runWithTenant(id, …).

export const DAY = /^\d{4}-\d{2}-\d{2}$/;

function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d <= new Date(`${to}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days.slice(0, 400);
}

const n = (v: unknown) => Number(v) || 0;
export type Range = { from: string; to: string; prevFrom: string; prevTo: string };
const inDays = (col: string, from: string, to: string) =>
  sql`${sql.raw(col)} >= (${from}::date)::timestamp AT TIME ZONE 'Europe/Oslo' AND ${sql.raw(col)} < (${to}::date + 1)::timestamp AT TIME ZONE 'Europe/Oslo'`;

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await getDb().execute(query)).rows as T[];
}

export async function salesStats({ from, to, prevFrom, prevTo }: Range) {
  const paid = sql`status IN ('paid', 'shipped')`;
  const total = (a: string, b: string) =>
    rows<{ orders: number; revenue: number }>(
      sql`SELECT count(*)::int AS orders, coalesce(sum(total_ore), 0)::bigint / 100.0 AS revenue FROM orders WHERE ${paid} AND ${inDays("paid_at", a, b)}`,
    );
  const [now, prev, daily, products, viewed] = await Promise.all([
    total(from, to),
    total(prevFrom, prevTo),
    rows<{ day: string; orders: number; revenue: number }>(
      sql`SELECT (paid_at AT TIME ZONE 'Europe/Oslo')::date::text AS day, count(*)::int AS orders, sum(total_ore)::bigint / 100.0 AS revenue
          FROM orders WHERE ${paid} AND ${inDays("paid_at", from, to)} GROUP BY 1`,
    ),
    rows<{ name: string; quantity: number; revenue: number }>(
      sql`SELECT i.name, sum(i.quantity)::int AS quantity, sum(i.unit_price_ore * i.quantity)::bigint / 100.0 AS revenue
          FROM order_items i JOIN orders o ON o.id = i.order_id
          WHERE o.status IN ('paid', 'shipped') AND ${inDays("o.paid_at", from, to)} GROUP BY 1 ORDER BY 3 DESC LIMIT 10`,
    ),
    rows<{ name: string; views: number; adds: number }>(
      sql`SELECT p.name, sum(s.views)::int AS views, sum(s.adds_to_cart)::int AS adds
          FROM product_stats s JOIN products p ON p.id = s.product_id
          WHERE s.day BETWEEN ${from}::date AND ${to}::date GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    ),
  ]);
  const byDay = new Map(daily.map((r) => [r.day, r]));
  return {
    totals: { orders: n(now[0]?.orders), revenue: n(now[0]?.revenue) },
    previous: { orders: n(prev[0]?.orders), revenue: n(prev[0]?.revenue) },
    daily: eachDay(from, to).map((date) => ({ date, orders: n(byDay.get(date)?.orders), revenue: n(byDay.get(date)?.revenue) })),
    products: products.map((r) => ({ name: r.name, quantity: n(r.quantity), revenue: n(r.revenue) })),
    viewed: viewed.map((r) => ({ name: r.name, views: n(r.views), adds: n(r.adds) })),
  };
}

export async function visitStats({ from, to, prevFrom, prevTo }: Range) {
  const sum = (a: string, b: string) =>
    rows<{ views: number; visits: number }>(
      sql`SELECT coalesce(sum(views), 0)::int AS views, coalesce(sum(visits), 0)::int AS visits FROM visit_stats WHERE kind = 'page' AND day BETWEEN ${a}::date AND ${b}::date`,
    );
  const top = (kind: string, order: "views" | "visits") =>
    rows<{ key: string; views: number; visits: number }>(
      sql`SELECT key, sum(views)::int AS views, sum(visits)::int AS visits FROM visit_stats
          WHERE kind = ${kind} AND day BETWEEN ${from}::date AND ${to}::date
          GROUP BY 1 ORDER BY ${sql.raw(order)} DESC, 1 LIMIT 10`,
    );
  const [now, prev, daily, pages, sources, devices, countries, cities] = await Promise.all([
    sum(from, to),
    sum(prevFrom, prevTo),
    rows<{ day: string; views: number; visits: number }>(
      sql`SELECT day::text, sum(views)::int AS views, sum(visits)::int AS visits FROM visit_stats
          WHERE kind = 'page' AND day BETWEEN ${from}::date AND ${to}::date GROUP BY 1`,
    ),
    top("page", "views"),
    top("source", "visits"),
    top("device", "visits"),
    top("country", "visits"),
    top("city", "visits"),
  ]);
  const byDay = new Map(daily.map((r) => [r.day, r]));
  const list = (r: { key: string; views: number; visits: number }[], by: "views" | "visits") => r.map((x) => ({ key: x.key, value: n(x[by]) }));
  return {
    totals: { views: n(now[0]?.views), visits: n(now[0]?.visits) },
    previous: { views: n(prev[0]?.views), visits: n(prev[0]?.visits) },
    daily: eachDay(from, to).map((date) => ({ date, views: n(byDay.get(date)?.views), visits: n(byDay.get(date)?.visits) })),
    pages: list(pages, "views"),
    sources: list(sources, "visits"),
    devices: list(devices, "visits"),
    countries: list(countries, "visits"),
    cities: list(cities, "visits"),
  };
}

/** Bookings (module booking) by the day of the appointment: how many, from where, no-shows and cancellations */
export async function bookingStats({ from, to, prevFrom, prevTo }: Range) {
  const total = (a: string, b: string) =>
    rows<{ bookings: number; online: number; no_show: number; cancelled: number; revenue: number }>(
      sql`SELECT count(*) FILTER (WHERE status <> 'cancelled')::int AS bookings,
                 count(*) FILTER (WHERE status <> 'cancelled' AND source = 'nett')::int AS online,
                 count(*) FILTER (WHERE status = 'no_show')::int AS no_show,
                 count(*) FILTER (WHERE status = 'cancelled' AND cancelled_by <> 'system')::int AS cancelled,
                 coalesce(sum(price_ore) FILTER (WHERE status IN ('confirmed', 'completed')), 0)::bigint / 100.0 AS revenue
          FROM bookings WHERE ${inDays("starts_at", a, b)}`,
    );
  const [now, prev, daily, services] = await Promise.all([
    total(from, to),
    total(prevFrom, prevTo),
    rows<{ day: string; bookings: number }>(
      sql`SELECT (starts_at AT TIME ZONE 'Europe/Oslo')::date::text AS day, count(*)::int AS bookings
          FROM bookings WHERE status <> 'cancelled' AND ${inDays("starts_at", from, to)} GROUP BY 1`,
    ),
    rows<{ name: string; bookings: number }>(
      sql`SELECT service_name AS name, count(*)::int AS bookings FROM bookings
          WHERE status <> 'cancelled' AND ${inDays("starts_at", from, to)} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    ),
  ]);
  const sum = (r?: { bookings: number; online: number; no_show: number; cancelled: number; revenue: number }) => ({
    bookings: n(r?.bookings),
    online: n(r?.online),
    noShow: n(r?.no_show),
    cancelled: n(r?.cancelled),
    revenue: n(r?.revenue),
  });
  const byDay = new Map(daily.map((r) => [r.day, r]));
  return {
    totals: sum(now[0]),
    previous: sum(prev[0]),
    daily: eachDay(from, to).map((date) => ({ date, bookings: n(byDay.get(date)?.bookings) })),
    services: services.map((r) => ({ name: r.name, bookings: n(r.bookings) })),
  };
}

/** Totals only, for the overview of every business: this period and the one before */
export async function summaryStats({ from, to, prevFrom, prevTo }: Range) {
  const paid = sql`status IN ('paid', 'shipped')`;
  const one = async (a: string, b: string) => {
    const [sales, visits, bookings] = await Promise.all([
      rows<{ orders: number; revenue: number }>(
        sql`SELECT count(*)::int AS orders, coalesce(sum(total_ore), 0)::bigint / 100.0 AS revenue FROM orders WHERE ${paid} AND ${inDays("paid_at", a, b)}`,
      ),
      rows<{ views: number; visits: number }>(
        sql`SELECT coalesce(sum(views), 0)::int AS views, coalesce(sum(visits), 0)::int AS visits FROM visit_stats WHERE kind = 'page' AND day BETWEEN ${a}::date AND ${b}::date`,
      ),
      rows<{ bookings: number }>(sql`SELECT count(*) FILTER (WHERE status <> 'cancelled')::int AS bookings FROM bookings WHERE ${inDays("starts_at", a, b)}`),
    ]);
    return {
      orders: n(sales[0]?.orders),
      revenue: n(sales[0]?.revenue),
      views: n(visits[0]?.views),
      visits: n(visits[0]?.visits),
      bookings: n(bookings[0]?.bookings),
    };
  };
  const [now, previous] = await Promise.all([one(from, to), one(prevFrom, prevTo)]);
  return { totals: now, previous };
}

export type SummaryStats = Awaited<ReturnType<typeof summaryStats>>;

/** The last `days` days up to and including today in Norway, and the same number of days before */
export function lastDays(days: number, now = new Date()): Range {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(now);
  const shift = (d: string, by: number) => {
    const x = new Date(`${d}T12:00:00Z`);
    x.setUTCDate(x.getUTCDate() + by);
    return x.toISOString().slice(0, 10);
  };
  const from = shift(today, -(days - 1));
  return { from, to: today, prevFrom: shift(from, -days), prevTo: shift(from, -1) };
}
