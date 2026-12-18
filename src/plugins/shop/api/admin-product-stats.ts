import "server-only";
import { and, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { osloToday } from "@/lib/admin/vat-report";

// The product statistics in Admin → Statistikk: anonymous views and add-to-carts (counted by the
// shop for every visitor, see productStats in the schema) next to what was actually bought.

export const STATS_PERIODS = [7, 30, 90, 365] as const;
export type StatsDays = (typeof STATS_PERIODS)[number];

export interface ProductStatsRow {
  productId: number;
  name: string;
  slug: string;
  image: string;
  published: boolean;
  views: number;
  addsToCart: number;
  /** Paid orders with the product, not cancelled */
  orders: number;
  units: number;
  revenueOre: number;
}

export interface ProductStats {
  from: string;
  rows: ProductStatsRow[];
  totals: { views: number; addsToCart: number; orders: number; units: number; revenueOre: number };
  /** The first day anything was counted, or null before the first visit */
  countingSince: string | null;
}

/** The date `days - 1` days before today in Norway, so the period includes today */
function startDate(days: number): string {
  const d = new Date(`${osloToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

export async function productStats(days: StatsDays): Promise<ProductStats> {
  const db = getDb();
  const from = startDate(days);
  const s = schema.productStats;
  const o = schema.orders;
  const i = schema.orderItems;
  const p = schema.products;

  const [counted, bought, products, [first]] = await Promise.all([
    db
      .select({ productId: s.productId, views: sql<number>`sum(${s.views})::int`, addsToCart: sql<number>`sum(${s.addsToCart})::int` })
      .from(s)
      .where(gte(s.day, from))
      .groupBy(s.productId),
    db
      .select({
        productId: i.productId,
        orders: sql<number>`count(distinct ${o.id})::int`,
        units: sql<number>`sum(${i.quantity})::int`,
        revenueOre: sql<number>`sum(${i.unitPriceOre} * ${i.quantity})::int`,
      })
      .from(i)
      .innerJoin(o, sql`${o.id} = ${i.orderId}`)
      .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), isNotNull(i.productId), sql`(${o.paidAt} at time zone 'Europe/Oslo')::date >= ${from}`))
      .groupBy(i.productId),
    db.select({ id: p.id, name: p.name, slug: p.slug, images: p.images, published: p.published }).from(p),
    db.select({ day: sql<string | null>`min(${s.day})::text` }).from(s),
  ]);

  const byId = new Map<number, ProductStatsRow>();
  const product = new Map(products.map((x) => [x.id, x]));
  const row = (productId: number) => {
    let r = byId.get(productId);
    if (!r) {
      const x = product.get(productId);
      r = {
        productId,
        name: x?.name ?? "Slettet produkt",
        slug: x?.slug ?? "",
        image: x?.images[0] ?? "",
        published: x?.published ?? false,
        views: 0,
        addsToCart: 0,
        orders: 0,
        units: 0,
        revenueOre: 0,
      };
      byId.set(productId, r);
    }
    return r;
  };
  for (const c of counted) Object.assign(row(c.productId), { views: c.views, addsToCart: c.addsToCart });
  for (const b of bought) if (b.productId) Object.assign(row(b.productId), { orders: b.orders, units: b.units, revenueOre: b.revenueOre });

  const rows = [...byId.values()];
  const sum = (key: "views" | "addsToCart" | "units" | "revenueOre") => rows.reduce((a, r) => a + r[key], 0);
  // Orders with several products count once in the total
  const [{ orders }] = await db
    .select({ orders: sql<number>`count(*)::int` })
    .from(o)
    .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), sql`(${o.paidAt} at time zone 'Europe/Oslo')::date >= ${from}`));

  return {
    from,
    rows,
    totals: { views: sum("views"), addsToCart: sum("addsToCart"), orders, units: sum("units"), revenueOre: sum("revenueOre") },
    countingSince: first?.day ?? null,
  };
}
