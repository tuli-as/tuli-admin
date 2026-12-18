import "server-only";
import { isNotNull, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ownerEmails, platformAdminEmails } from "@/lib/auth/owners";
import { hasModule } from "@/lib/tenant/context";

// Customers are the Neon Auth users (schema neon_auth, managed by Neon).
// We only read from it; accounts are created through sign-up.

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
}

/**
 * The business's own people: the owners (ADMIN_EMAILS), those given access under Tilganger, and Tuli's
 * people. They log in with the same accounts as the customers, but are not customers in the counts and
 * the alerts (simulering 2026-11-29: the first day said «Nye kunder i dag: 1» and «Ny kunde», and it was
 * the owner). Lower case.
 */
export async function teamEmails(): Promise<string[]> {
  const [owners, rows] = await Promise.all([
    ownerEmails(),
    getDb()
      .select({ email: schema.adminUsers.email })
      .from(schema.adminUsers)
      .catch(() => [] as { email: string }[]),
  ]);
  return [...new Set([...owners, ...platformAdminEmails(), ...rows.map((r) => r.email.trim().toLowerCase())])];
}

/** «Not one of the team» for an e-mail column in raw SQL */
export function notTeam(email: SQL, team: string[]): SQL {
  if (!team.length) return sql`true`;
  return sql`lower(${email}) not in (${sql.join(
    team.map((e) => sql`${e}`),
    sql`, `
  )})`;
}

/** Postgres "relation does not exist", also when Drizzle wraps it */
const missingTable = (error: unknown): boolean => {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "42P01" || e?.cause?.code === "42P01";
};

/**
 * The accounts in the business's Neon Auth. Empty when Neon Auth lives in another database (the
 * test business borrows another business's login), instead of breaking the admin pages.
 */
export async function listCustomers(): Promise<AdminCustomer[]> {
  try {
    return await queryCustomers();
  } catch (error) {
    if (missingTable(error)) return [];
    throw error;
  }
}

async function queryCustomers(): Promise<AdminCustomer[]> {
  const { rows } = await getDb().execute<{
    id: string;
    name: string | null;
    email: string;
    email_verified: boolean | null;
    created_at: string;
    last_login_at: string | null;
  }>(sql`
    select u.id, u.name, u.email, u."emailVerified" as email_verified, u."createdAt" as created_at,
           max(s."createdAt") as last_login_at
    from neon_auth."user" u
    left join neon_auth.session s on s."userId" = u.id
    where coalesce(u.banned, false) = false
    group by u.id
    order by u."createdAt" desc
  `);

  return rows.map((r) => ({
    id: r.id,
    name: r.name || "",
    email: r.email,
    emailVerified: Boolean(r.email_verified),
    createdAt: new Date(r.created_at),
    lastLoginAt: r.last_login_at ? new Date(r.last_login_at) : null,
  }));
}

/** Accounts created within the last `days` days */
export function countNewCustomers(customers: { createdAt: Date | null }[], days = 30): number {
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  return customers.filter((c) => c.createdAt && c.createdAt.getTime() > since).length;
}

export interface CustomerRow {
  /** Account id; null for customers from the old shop who have no account here yet */
  id: string | null;
  name: string;
  email: string;
  createdAt: Date | null;
  lastLoginAt: Date | null;
  /** In the customer club: joined here, or signed up for the newsletter in the old shop */
  member: boolean;
  memberSince: Date | null;
  /** Paid orders here plus orders in the old shop */
  orders: number;
  /** Appointments booked (not cancelled), with the booking module */
  bookings: number;
  /** Course seats signed up for (not cancelled), with the courses module */
  courses: number;
}

/** Someone who has booked an appointment or signed up for a course, one per e-mail address */
export interface BookingCustomer {
  /** Lower case */
  email: string;
  name: string;
  phone: string;
  /** Account id from the newest booking or sign-up with one; empty without */
  userId: string;
  bookings: number;
  courses: number;
  /** First and last booking or sign-up made */
  firstAt: Date;
  lastAt: Date;
}

type PersonRow = {
  email: string;
  name: string;
  phone: string;
  user_id: string;
  kept: number;
  first_at: string | Date;
  last_at: string | Date;
};

/** One row per e-mail from the bookings and the course sign-ups, with the count of each. Pure, for the tests. */
export function mergeBookingCustomers(bookings: PersonRow[], signups: PersonRow[]): BookingCustomer[] {
  const byEmail = new Map<string, BookingCustomer>();
  const add = (r: PersonRow, kind: "bookings" | "courses") => {
    const email = r.email.trim().toLowerCase();
    if (!email) return;
    const firstAt = new Date(r.first_at);
    const lastAt = new Date(r.last_at);
    const c = byEmail.get(email);
    if (!c) {
      byEmail.set(email, { email, name: r.name, phone: r.phone, userId: r.user_id, bookings: 0, courses: 0, [kind]: Number(r.kept), firstAt, lastAt });
      return;
    }
    c[kind] += Number(r.kept);
    if (firstAt < c.firstAt) c.firstAt = firstAt;
    // The newest name, phone and account
    if (lastAt > c.lastAt) {
      c.lastAt = lastAt;
      c.name = r.name || c.name;
      c.phone = r.phone || c.phone;
      c.userId = r.user_id || c.userId;
    } else {
      c.name ||= r.name;
      c.phone ||= r.phone;
      c.userId ||= r.user_id;
    }
  };
  for (const r of bookings) add(r, "bookings");
  for (const r of signups) add(r, "courses");
  return [...byEmail.values()];
}

/**
 * Those who booked an appointment or signed up for a course, for the businesses with those modules
 * (simulering 2026-11-29, F3: a barber's list said «0 kunder» after a booking). Not the business's own
 * people (teamEmails), and not those whose only booking was a hold that ran out. Empty without the modules,
 * and when the table is not there yet (course_signups before migration 0041).
 */
export async function listBookingCustomers(): Promise<BookingCustomer[]> {
  const [booking, courses] = await Promise.all([hasModule("booking"), hasModule("courses")]);
  if (!booking && !courses) return [];
  const team = await teamEmails();
  const db = getDb();
  const people = (query: Promise<{ rows: PersonRow[] }>) =>
    query
      .then((r) => r.rows)
      .catch((error) => {
        if (missingTable(error)) return [] as PersonRow[];
        throw error;
      });
  const b = schema.bookings;
  const c = schema.courseSignups;
  const [bookingRows, signupRows] = await Promise.all([
    booking
      ? people(
          db.execute<PersonRow>(sql`
            select lower(${b.customerEmail}) as email,
                   (array_agg(${b.customerName} order by ${b.createdAt} desc))[1] as name,
                   (array_agg(${b.customerPhone} order by ${b.createdAt} desc))[1] as phone,
                   coalesce((array_agg(${b.customerUserId} order by ${b.createdAt} desc) filter (where ${b.customerUserId} <> ''))[1], '') as user_id,
                   (count(*) filter (where ${b.status} in ('confirmed', 'completed', 'no_show')))::int as kept,
                   min(${b.createdAt}) as first_at, max(${b.createdAt}) as last_at
            from ${b}
            where ${b.customerEmail} <> '' and ${b.status} <> 'held' and ${b.cancelledBy} <> 'system' and ${notTeam(sql`${b.customerEmail}`, team)}
            group by lower(${b.customerEmail})
          `)
        )
      : Promise.resolve([] as PersonRow[]),
    courses
      ? people(
          db.execute<PersonRow>(sql`
            select lower(${c.customerEmail}) as email,
                   (array_agg(${c.customerName} order by ${c.createdAt} desc))[1] as name,
                   (array_agg(${c.customerPhone} order by ${c.createdAt} desc))[1] as phone,
                   coalesce((array_agg(${c.customerUserId} order by ${c.createdAt} desc) filter (where ${c.customerUserId} <> ''))[1], '') as user_id,
                   (count(*) filter (where ${c.status} = 'confirmed'))::int as kept,
                   min(${c.createdAt}) as first_at, max(${c.createdAt}) as last_at
            from ${c}
            where ${c.customerEmail} <> '' and ${c.status} <> 'held' and ${c.cancelledBy} <> 'system' and ${notTeam(sql`${c.customerEmail}`, team)}
            group by lower(${c.customerEmail})
          `)
        )
      : Promise.resolve([] as PersonRow[]),
  ]);
  return mergeBookingCustomers(bookingRows, signupRows);
}

/**
 * Everyone who is a customer: accounts here, customers from the old Shopify store who have not made an
 * account yet, and those who booked an appointment or signed up for a course (listBookingCustomers).
 * Shopify newsletter subscribers count as club members.
 */
export async function listAllCustomers(): Promise<CustomerRow[]> {
  const db = getDb();
  const [accounts, club, legacy, orders, booked] = await Promise.all([
    listCustomers(),
    db.select().from(schema.clubMembers),
    db.select().from(schema.legacyCustomers),
    db
      .select({ customerId: schema.orders.customerId, email: schema.orders.email })
      .from(schema.orders)
      .where(isNotNull(schema.orders.paidAt)),
    listBookingCustomers(),
  ]);
  const clubByUser = new Map(club.map((m) => [m.userId, m]));
  const clubByEmail = new Map(club.map((m) => [m.email.toLowerCase(), m]));
  const legacyByEmail = new Map(legacy.map((l) => [l.email, l]));
  const ordersFor = (id: string | null, email: string) =>
    orders.filter((o) => (id && o.customerId === id) || o.email.toLowerCase() === email).length;

  const rows: CustomerRow[] = accounts.map((a) => {
    const email = a.email.toLowerCase();
    const row = clubByUser.get(a.id);
    const old = legacyByEmail.get(email);
    // No club row yet: a newsletter subscriber from the old shop is a member (joins on next visit)
    const member = row ? !row.leftAt : Boolean(old?.acceptsMarketing);
    return {
      id: a.id,
      name: a.name || (old ? `${old.firstName} ${old.lastName}`.trim() : ""),
      email: a.email,
      createdAt: a.createdAt,
      lastLoginAt: a.lastLoginAt,
      member,
      memberSince: row && !row.leftAt ? row.joinedAt : null,
      orders: ordersFor(a.id, email) + (old?.totalOrders ?? 0),
      bookings: 0,
      courses: 0,
    };
  });

  const accountEmails = new Set(accounts.map((a) => a.email.toLowerCase()));
  for (const l of legacy) {
    if (accountEmails.has(l.email)) continue;
    const row = clubByEmail.get(l.email);
    rows.push({
      id: null,
      name: `${l.firstName} ${l.lastName}`.trim(),
      email: l.email,
      createdAt: null,
      lastLoginAt: null,
      member: row ? !row.leftAt : l.acceptsMarketing,
      memberSince: null,
      orders: ordersFor(null, l.email) + l.totalOrders,
      bookings: 0,
      courses: 0,
    });
  }

  // The counts on the rows that are there (by e-mail, or the account that booked), and a row for the rest
  const byEmail = new Map(rows.map((r) => [r.email.toLowerCase(), r]));
  const byId = new Map(rows.filter((r) => r.id).map((r) => [r.id!, r]));
  for (const b of booked) {
    const row = byEmail.get(b.email) ?? (b.userId ? byId.get(b.userId) : undefined);
    if (row) {
      row.bookings += b.bookings;
      row.courses += b.courses;
      continue;
    }
    const inClub = clubByEmail.get(b.email);
    rows.push({
      id: null,
      name: b.name,
      email: b.email,
      createdAt: null,
      lastLoginAt: null,
      member: inClub ? !inClub.leftAt : false,
      memberSince: null,
      orders: ordersFor(null, b.email),
      bookings: b.bookings,
      courses: b.courses,
    });
  }
  return rows;
}
