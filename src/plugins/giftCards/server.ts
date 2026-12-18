import { and, desc, eq, gte, ilike, isNotNull, ne, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { formatPrice } from "@/lib/utils";
import { VARSEL_PER_SLAG, type Varsel } from "@/lib/varsler/types";
import { definePluginServer, kr } from "../define-server";

const formatKr = (ore: number) => formatPrice(ore / 100);

/** Gift cards bought online (not those made in the admin, nor bonus cards) */
async function giftCards(since: Date): Promise<Varsel[]> {
  const g = schema.giftCards;
  const rows = await getDb()
    .select({ id: g.id, amountOre: g.amountOre, buyerName: g.buyerName, paidAt: g.paidAt })
    .from(g)
    .where(and(eq(g.source, "nett"), isNotNull(g.paidAt), ne(g.status, "cancelled"), gte(g.paidAt, since)))
    .orderBy(desc(g.paidAt))
    .limit(VARSEL_PER_SLAG);
  return rows.map((r) => ({
    id: `gavekort-${r.id}`,
    kind: "gavekort",
    title: "Gavekort solgt",
    text: [formatKr(r.amountOre), r.buyerName].filter(Boolean).join(" · "),
    at: r.paidAt!.toISOString(),
    href: `/admin/gavekort/${r.id}`,
  }));
}

export default definePluginServer({
  id: "giftCards",
  varsler: giftCards,
  home: {
    // Where there is no shop: the gift cards are what is sold online
    ordersToday: { order: 2, label: "Gavekort solgt i dag", href: "/admin/gavekort" },
  },
  search: async ({ like }) => {
    const cards = await getDb()
      .select({ id: schema.giftCards.id, code: schema.giftCards.code, buyer: schema.giftCards.buyerName, balance: schema.giftCards.balanceOre })
      .from(schema.giftCards)
      .where(or(ilike(schema.giftCards.code, like), ilike(schema.giftCards.buyerName, like), ilike(schema.giftCards.buyerEmail, like), ilike(schema.giftCards.recipientName, like)))
      .limit(4);
    return cards.map((c) => ({ group: "Gavekort", label: c.code, hint: `${c.buyer ? `${c.buyer} · ` : ""}${kr(c.balance)} igjen`, href: `/admin/gavekort/${c.id}` }));
  },
});
