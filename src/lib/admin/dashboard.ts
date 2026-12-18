import "server-only";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { LOW_STOCK } from "@/plugins/shop/api/admin-products";
import { notTeam, teamEmails } from "@/lib/admin/customers";
import { addDays, osloParts, osloToUtc } from "@/lib/booking/time";

// What Admin → Oversikt shows, fetched as small queries: counts done by the database, and only the
// sales of the last 60 days (for the last 30 and the 30 before) and the latest five. Before this, the
// overview loaded every customer, order and gift card to count them (2026-11-21).

const DAY_MS = 86_400_000;

/** A paid order as the overview needs it: what it sold for, who, when and its status */
export type DashboardOrder = Pick<
  typeof schema.orders.$inferSelect,
  "id" | "name" | "email" | "status" | "paidAt" | "cancelledAt" | "shippingMethod" | "subtotalOre" | "discountOre" | "shippingOre"
>;

/** A gift card bought online (kept apart from orders: it is payment in advance, not a sale of goods) */
export interface SoldGiftCard {
  id: number;
  amountOre: number;
  paidAt: Date;
  buyerName: string;
  buyerEmail: string;
}

const orderColumns = {
  id: schema.orders.id,
  name: schema.orders.name,
  email: schema.orders.email,
  status: schema.orders.status,
  paidAt: schema.orders.paidAt,
  cancelledAt: schema.orders.cancelledAt,
  shippingMethod: schema.orders.shippingMethod,
  subtotalOre: schema.orders.subtotalOre,
  discountOre: schema.orders.discountOre,
  shippingOre: schema.orders.shippingOre,
};

/** Paid, not cancelled orders from the last 60 days and the latest five (the same order only once) */
export async function dashboardOrders(): Promise<DashboardOrder[]> {
  const db = getDb();
  const paid = and(isNotNull(schema.orders.paidAt), isNull(schema.orders.cancelledAt));
  const [recent, latest] = await Promise.all([
    db.select(orderColumns).from(schema.orders).where(and(paid, gte(schema.orders.paidAt, new Date(Date.now() - 60 * DAY_MS)))),
    db.select(orderColumns).from(schema.orders).where(paid).orderBy(desc(schema.orders.paidAt)).limit(5),
  ]);
  return uniqueBy([...recent, ...latest], (o) => o.id);
}

/** Gift cards bought online, paid and not cancelled: the last 60 days and the latest five */
export async function dashboardGiftCards(): Promise<SoldGiftCard[]> {
  const db = getDb();
  const g = schema.giftCards;
  const columns = { id: g.id, amountOre: g.amountOre, paidAt: g.paidAt, buyerName: g.buyerName, buyerEmail: g.buyerEmail };
  const sold = and(eq(g.source, "nett"), isNotNull(g.paidAt), ne(g.status, "cancelled"));
  const [recent, latest] = await Promise.all([
    db.select(columns).from(g).where(and(sold, gte(g.paidAt, new Date(Date.now() - 60 * DAY_MS)))),
    db.select(columns).from(g).where(sold).orderBy(desc(g.paidAt)).limit(5),
  ]);
  return uniqueBy([...recent, ...latest], (c) => c.id).map((c) => ({ ...c, paidAt: c.paidAt! }));
}

/** Orders paid and waiting to be sent */
export async function countOrdersToSend(): Promise<number> {
  const [row] = await getDb().select({ n: count() }).from(schema.orders).where(eq(schema.orders.status, "paid"));
  return row?.n ?? 0;
}

/** Published products that are sold out, and products with low tracked stock (as on Admin → Produkter) */
export async function countStockWarnings(): Promise<{ soldOut: number; lowStock: number }> {
  const p = schema.products;
  const [row] = await getDb()
    .select({
      soldOut: sql<number>`count(*) filter (where ${p.published} and (case when ${p.stock} is not null then ${p.stock} <= 0 else not ${p.inStock} end))::int`,
      lowStock: sql<number>`count(*) filter (where ${p.stock} is not null and ${p.stock} > 0 and ${p.stock} <= ${LOW_STOCK})::int`,
    })
    .from(p);
  return { soldOut: row?.soldOut ?? 0, lowStock: row?.lowStock ?? 0 };
}

/** Bookings starting today (Oslo time) that are booked: not cancelled and not held while someone pays */
export async function countBookingsToday(): Promise<number> {
  const date = osloParts(new Date()).date;
  const b = schema.bookings;
  const [row] = await getDb()
    .select({ n: count() })
    .from(b)
    .where(and(inArray(b.status, ["confirmed", "completed", "no_show"]), gte(b.startsAt, osloToUtc(date, 0)), sql`${b.startsAt} < ${osloToUtc(addDays(date, 1), 0)}`));
  return row?.n ?? 0;
}

/**
 * Customers as on Admin → Kunder (accounts here, and customers from the old shop without an account),
 * accounts made the last 30 days, and members who joined the last 30 days.
 */
export async function customerCounts(): Promise<{ total: number; newCustomers: number; newMembers: number }> {
  const db = getDb();
  const team = await teamEmails();
  try {
    const { rows } = await db.execute<{ total: number; new_customers: number; new_members: number }>(sql`
      with accounts as (
        select id::text as id, lower(email) as email, "createdAt" as created_at
        from neon_auth."user"
        where coalesce(banned, false) = false and ${notTeam(sql`email`, team)}
      )
      select
        ((select count(*) from accounts)
          + (select count(*) from legacy_customers l where not exists (select 1 from accounts a where a.email = l.email)))::int as total,
        (select count(*) from accounts where created_at > now() - interval '30 days')::int as new_customers,
        (select count(*) from club_members m join accounts a on a.id = m.user_id
          where m.left_at is null and m.joined_at >= now() - interval '30 days')::int as new_members
    `);
    const r = rows[0];
    return { total: Number(r?.total ?? 0), newCustomers: Number(r?.new_customers ?? 0), newMembers: Number(r?.new_members ?? 0) };
  } catch (error) {
    // Neon Auth in another database (a test business borrows another's login): only the old shop's customers
    if (!missingTable(error)) throw error;
    const [row] = await db.select({ n: count() }).from(schema.legacyCustomers);
    return { total: row?.n ?? 0, newCustomers: 0, newMembers: 0 };
  }
}

/** Postgres "relation does not exist", also when Drizzle wraps it */
function missingTable(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "42P01" || e?.cause?.code === "42P01";
}

function uniqueBy<T>(list: T[], key: (x: T) => number): T[] {
  const seen = new Set<number>();
  return list.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
}

// ---- The calendar on Hjem (Ryan 2026-11-28): the booked appointments and the course sessions ----

/** One thing in the calendar: an appointment, a course session, an order or a gift card sold */
export interface CalendarEvent {
  kind: "booking" | "kurs" | "ordre" | "gavekort";
  at: Date;
  title: string;
  /** Who it is with, the seats taken, or what it came to */
  note: string;
  href: string;
}

/** What the business has, so the calendar asks only for that */
export interface CalendarScope {
  booking: boolean;
  courses: boolean;
  shop: boolean;
  giftCards: boolean;
}

export type CalendarDay = { bookings: number; courses: number; orders: number };

const kroner = (ore: number) => `${new Intl.NumberFormat("nb-NO").format(Math.round(ore / 100))} kr`;

/** The days of a month (Oslo) with how many appointments, sessions and orders (gift cards too) each has */
export async function calendarMonth(month: string, scope: CalendarScope): Promise<Record<string, CalendarDay>> {
  const { from, to } = monthBounds(month);
  const found = await eventsBetween(from, to, scope, { light: true });
  const days: Record<string, CalendarDay> = {};
  for (const x of found) {
    const day = (days[osloParts(x.at).date] ??= { bookings: 0, courses: 0, orders: 0 });
    if (x.kind === "booking") day.bookings++;
    else if (x.kind === "kurs") day.courses++;
    else day.orders++;
  }
  return days;
}

/** Everything on one day (Oslo), in time order: appointments, course sessions, orders and gift cards */
export async function dayEvents(date: string, scope: CalendarScope): Promise<CalendarEvent[]> {
  return eventsBetween(osloToUtc(date, 0), osloToUtc(addDays(date, 1), 0), scope);
}

/** The next appointments and course sessions from now */
export async function upcomingEvents(scope: CalendarScope, limit = 3): Promise<CalendarEvent[]> {
  const found = await eventsBetween(new Date(), new Date(Date.now() + 120 * DAY_MS), { ...scope, shop: false, giftCards: false }, { limit });
  return found.slice(0, limit);
}

/**
 * The calendar's things between two moments. Appointments that hold the time (confirmed, done, did not
 * come), sessions not cancelled, paid orders not cancelled and gift cards bought online. `light` fetches
 * only the times (the month view); `limit` the first few of each kind.
 */
async function eventsBetween(from: Date, to: Date, scope: CalendarScope, { light = false, limit }: { light?: boolean; limit?: number } = {}): Promise<CalendarEvent[]> {
  const db = getDb();
  const b = schema.bookings;
  const s = schema.courseSessions;
  const c = schema.courses;
  const o = schema.orders;
  const g = schema.giftCards;
  const take = <T extends { limit: (n: number) => unknown }>(q: T) => (limit ? (q.limit(limit) as unknown as T) : q);
  const [bookings, sessions, orders, cards] = await Promise.all([
    scope.booking
      ? take(
          db
            .select({ at: b.startsAt, service: b.serviceName, customer: b.customerName })
            .from(b)
            .where(and(inArray(b.status, ["confirmed", "completed", "no_show"]), gte(b.startsAt, from), sql`${b.startsAt} < ${to}`))
            .orderBy(b.startsAt)
            .$dynamic()
        )
      : [],
    scope.courses
      ? take(
          db
            .select({ at: s.startsAt, courseId: s.courseId, title: c.title, kind: c.kind, sessionSeats: s.seatsTaken, courseSeats: c.seatsTaken, capacity: c.capacity })
            .from(s)
            .innerJoin(c, eq(c.id, s.courseId))
            .where(and(isNull(s.cancelledAt), gte(s.startsAt, from), sql`${s.startsAt} < ${to}`))
            .orderBy(s.startsAt)
            .$dynamic()
        )
      : [],
    scope.shop
      ? take(
          db
            .select({ id: o.id, at: o.paidAt, name: o.name, email: o.email, ore: sql<number>`(${o.subtotalOre} - ${o.discountOre} + ${o.shippingOre})::int` })
            .from(o)
            .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), gte(o.paidAt, from), sql`${o.paidAt} < ${to}`))
            .orderBy(o.paidAt)
            .$dynamic()
        )
      : [],
    scope.giftCards
      ? take(
          db
            .select({ id: g.id, at: g.paidAt, name: g.buyerName, email: g.buyerEmail, ore: g.amountOre })
            .from(g)
            .where(and(eq(g.source, "nett"), isNotNull(g.paidAt), ne(g.status, "cancelled"), gte(g.paidAt, from), sql`${g.paidAt} < ${to}`))
            .orderBy(g.paidAt)
            .$dynamic()
        )
      : [],
  ]);
  const events: CalendarEvent[] = [
    ...bookings.map((x): CalendarEvent => ({ kind: "booking", at: x.at, title: light ? "" : x.service, note: x.customer, href: `/admin/booking?dag=${osloParts(x.at).date}` })),
    ...sessions.map((x): CalendarEvent => {
      const taken = x.kind === "rekke" ? x.courseSeats : x.sessionSeats;
      return { kind: "kurs", at: x.at, title: x.title, note: `${taken} av ${x.capacity} ${x.capacity === 1 ? "plass" : "plasser"}`, href: `/admin/kurs/${x.courseId}` };
    }),
    ...orders.map((x): CalendarEvent => ({ kind: "ordre", at: x.at!, title: `Ordre #${x.id}`, note: `${x.name || x.email} · ${kroner(x.ore)}`, href: `/admin/ordrer/${x.id}` })),
    ...cards.map((x): CalendarEvent => ({ kind: "gavekort", at: x.at!, title: "Gavekort", note: `${x.name || x.email} · ${kroner(x.ore)}`, href: `/admin/gavekort/${x.id}` })),
  ];
  return events.sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ---- The numbers row on Hjem (Ryan 2026-11-28): the sales of the month the calendar shows, the rest today ----

/** The first moment of a month (YYYY-MM) in Oslo, and of the month after */
function monthBounds(month: string): { from: Date; to: Date } {
  const next = new Date(`${month}-15T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from: osloToUtc(`${month}-01`, 0), to: osloToUtc(`${next.toISOString().slice(0, 7)}-01`, 0) };
}

/** What was sold between two moments: paid orders (goods after discounts, plus shipping) and gift cards bought online */
export async function salesBetween(from: Date, to: Date): Promise<number> {
  const db = getDb();
  const o = schema.orders;
  const g = schema.giftCards;
  const [[orders], [cards]] = await Promise.all([
    db
      .select({ ore: sql<number>`coalesce(sum(${o.subtotalOre} - ${o.discountOre} + ${o.shippingOre}), 0)::int` })
      .from(o)
      .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), gte(o.paidAt, from), sql`${o.paidAt} < ${to}`)),
    db
      .select({ ore: sql<number>`coalesce(sum(${g.amountOre}), 0)::int` })
      .from(g)
      .where(and(eq(g.source, "nett"), isNotNull(g.paidAt), ne(g.status, "cancelled"), gte(g.paidAt, from), sql`${g.paidAt} < ${to}`)),
  ]);
  return Number(orders?.ore ?? 0) + Number(cards?.ore ?? 0);
}

/** The sales of a month, and of the month before it (for the change) */
export async function monthSales(month: string): Promise<{ total: number; previous: number }> {
  const { from, to } = monthBounds(month);
  const before = new Date(`${month}-15T12:00:00Z`);
  before.setUTCMonth(before.getUTCMonth() - 1);
  const [total, previous] = await Promise.all([salesBetween(from, to), salesBetween(monthBounds(before.toISOString().slice(0, 7)).from, from)]);
  return { total, previous };
}

/** Today in Oslo: orders and gift cards paid, and new customer accounts */
export async function todayCounts({ shop, giftCards }: { shop: boolean; giftCards: boolean }): Promise<{ orders: number; giftCards: number; newCustomers: number }> {
  const db = getDb();
  const date = osloParts(new Date()).date;
  const from = osloToUtc(date, 0);
  const to = osloToUtc(addDays(date, 1), 0);
  const o = schema.orders;
  const g = schema.giftCards;
  const newCustomers = async () => {
    try {
      const team = await teamEmails();
      const { rows } = await db.execute<{ n: number }>(
        sql`select count(*)::int as n from neon_auth."user" where coalesce(banned, false) = false and ${notTeam(sql`email`, team)} and "createdAt" >= ${from} and "createdAt" < ${to}`
      );
      return Number(rows[0]?.n ?? 0);
    } catch (error) {
      if (!missingTable(error)) throw error;
      return 0;
    }
  };
  const [[orders], [cards], customers] = await Promise.all([
    shop ? db.select({ n: count() }).from(o).where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), gte(o.paidAt, from), sql`${o.paidAt} < ${to}`)) : [{ n: 0 }],
    giftCards ? db.select({ n: count() }).from(g).where(and(eq(g.source, "nett"), isNotNull(g.paidAt), ne(g.status, "cancelled"), gte(g.paidAt, from), sql`${g.paidAt} < ${to}`)) : [{ n: 0 }],
    newCustomers(),
  ]);
  return { orders: orders?.n ?? 0, giftCards: cards?.n ?? 0, newCustomers: customers };
}
