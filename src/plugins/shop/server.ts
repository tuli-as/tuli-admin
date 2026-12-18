import { and, count, desc, eq, gte, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { formatPrice } from "@/lib/utils";
import { VARSEL_PER_SLAG, type Varsel } from "@/lib/varsler/types";
import { countOrdersToSend, countStockWarnings } from "@/lib/admin/dashboard";
import { LOW_STOCK } from "./api/admin-products";
import { definePluginServer, kr } from "../define-server";

const formatKr = (ore: number) => formatPrice(ore / 100);

async function orders(since: Date): Promise<Varsel[]> {
  const o = schema.orders;
  const rows = await getDb()
    .select({ id: o.id, name: o.name, totalOre: o.totalOre, paidAt: o.paidAt })
    .from(o)
    .where(and(isNotNull(o.paidAt), isNull(o.cancelledAt), gte(o.paidAt, since)))
    .orderBy(desc(o.paidAt))
    .limit(VARSEL_PER_SLAG);
  return rows.map((r) => ({
    id: `ordre-${r.id}`,
    kind: "ordre",
    title: `Ny ordre #${r.id}`,
    text: [r.name, formatKr(r.totalOre)].filter(Boolean).join(" · "),
    at: r.paidAt!.toISOString(),
    href: `/admin/ordrer/${r.id}`,
  }));
}

export default definePluginServer({
  id: "shop",
  varsler: orders,
  start: {
    count: async () => (await getDb().select({ n: count() }).from(schema.products))[0]?.n ?? 0,
    steps: (products, s) => [
      { done: products > 0, label: "Legg inn de første varene", href: "/admin/produkter" },
      { done: Boolean(s.shipping.setAt), label: "Sett fraktprisen", href: "/admin/frakt" },
    ],
  },
  home: {
    attention: async () => {
      const stock = await countStockWarnings();
      return [
        { n: stock.soldOut, label: "utsolgt", href: "/admin/produkter?status=utsolgt", warn: true },
        { n: stock.lowStock, label: "med lavt lager", href: "/admin/produkter?status=lavt", warn: true, title: `${LOW_STOCK} eller færre igjen` },
      ];
    },
    waiting: {
      order: 1,
      count: countOrdersToSend,
      card: (n) => ({ label: "Ordrer til sending", n, note: n ? "Venter på deg" : "Alt er sendt", href: "/admin/ordrer?status=sending" }),
    },
    // Named for what is sold (simulering 2026-11-29: «Bestillinger i dag» went to Gavekort at a barber)
    ordersToday: { order: 1, label: "Bestillinger i dag", href: "/admin/ordrer" },
  },
  search: async ({ like, number }) => {
    const db = getDb();
    const [products, orders] = await Promise.all([
      db.select({ id: schema.products.id, name: schema.products.name, price: schema.products.priceOre }).from(schema.products).where(ilike(schema.products.name, like)).limit(4),
      db
        .select({ id: schema.orders.id, name: schema.orders.name, email: schema.orders.email, total: schema.orders.subtotalOre, status: schema.orders.status })
        .from(schema.orders)
        .where(number !== null ? eq(schema.orders.id, number) : or(ilike(schema.orders.name, like), ilike(schema.orders.email, like)))
        .orderBy(desc(schema.orders.id))
        .limit(4),
    ]);
    return [
      ...products.map((p) => ({ group: "Produkter", label: p.name, hint: kr(p.price), href: `/admin/produkter/${p.id}` })),
      ...orders.map((o) => ({ group: "Ordrer", label: `Ordre #${o.id}${o.name ? ` · ${o.name}` : ""}`, hint: o.email || undefined, href: `/admin/ordrer/${o.id}` })),
    ];
  },
});
