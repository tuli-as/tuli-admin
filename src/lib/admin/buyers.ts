import "server-only";
import { and, desc, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { listSubscribers } from "@/lib/admin/subscribers";

// Customers for Admin → Kunder without the customer club: a customer is everyone who has paid for an order or signed up for the newsletter, one per e-mail address (cancelled orders
// are left out of the sums).

export interface Customer {
  email: string;
  name: string;
  phone: string;
  city: string;
  orders: number;
  /** What they have bought for, incl. VAT and shipping, after discounts */
  spentOre: number;
  /** First purchase or sign-up, whichever came first */
  since: Date;
  lastOrderAt: Date | null;
  /** On the newsletter list now */
  newsletter: boolean;
  /** Signed up, then unsubscribed */
  unsubscribed: boolean;
}

export async function listCustomers(): Promise<Customer[]> {
  const o = schema.orders;
  const [buyers, subscribers] = await Promise.all([
    getDb()
      .select({
        email: sql<string>`lower(${o.email})`,
        // The newest order's name, phone and town
        name: sql<string>`(array_agg(${o.name} order by ${o.paidAt} desc))[1]`,
        phone: sql<string>`(array_agg(${o.phone} order by ${o.paidAt} desc))[1]`,
        city: sql<string>`(array_agg(${o.city} order by ${o.paidAt} desc))[1]`,
        orders: sql<number>`count(*)::int`,
        spentOre: sql<number>`sum(${o.subtotalOre} - ${o.discountOre} + ${o.shippingOre})::int`,
        firstOrderAt: sql<Date>`min(${o.paidAt})`,
        lastOrderAt: sql<Date>`max(${o.paidAt})`,
      })
      .from(o)
      .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), sql`${o.email} <> ''`))
      .groupBy(sql`lower(${o.email})`)
      .orderBy(desc(sql`max(${o.paidAt})`)),
    listSubscribers(),
  ]);

  const byEmail = new Map<string, Customer>();
  for (const b of buyers) {
    byEmail.set(b.email, {
      email: b.email,
      name: b.name,
      phone: b.phone,
      city: b.city,
      orders: b.orders,
      spentOre: b.spentOre,
      since: new Date(b.firstOrderAt),
      lastOrderAt: new Date(b.lastOrderAt),
      newsletter: false,
      unsubscribed: false,
    });
  }
  for (const s of subscribers) {
    const c = byEmail.get(s.email);
    const active = s.unsubscribedAt == null;
    if (c) {
      c.newsletter = active;
      c.unsubscribed = !active;
      if (s.subscribedAt < c.since) c.since = s.subscribedAt;
      if (!c.name) c.name = s.name;
    } else {
      byEmail.set(s.email, {
        email: s.email,
        name: s.name,
        phone: "",
        city: "",
        orders: 0,
        spentOre: 0,
        since: s.subscribedAt,
        lastOrderAt: null,
        newsletter: active,
        unsubscribed: !active,
      });
    }
  }
  // Newest activity first: last purchase, or sign-up for those who have not bought anything
  return [...byEmail.values()].sort((a, b) => (b.lastOrderAt ?? b.since).getTime() - (a.lastOrderAt ?? a.since).getTime());
}

/** Customers who arrived (first purchase or sign-up) the last 30 days */
export function countNewCustomers(customers: Pick<Customer, "since">[], now = Date.now()): number {
  const monthAgo = now - 30 * 86_400_000;
  return customers.filter((c) => c.since.getTime() >= monthAgo).length;
}
