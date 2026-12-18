import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { tenantCache } from "@/lib/tenant/cache";
import { bestSale, SALE_SCOPES, type Sale, type SaleProduct, type SaleScope } from "../shared/sale-rules";

// The sales running today (kind "sale" in Admin → Kampanjer, Ryan 2026-11-28): a real discount on the
// shop's products for a period. Laid over the prices in the catalog (src/plugins/shop/api/catalog.ts) and in the cart
// (src/plugins/shop/api/orders.ts priceCart), so the cards, the product page, the cart and the payment agree. Not in
// the till in the shop: its prices are kept as entered (kassasystemlova).

// The same tag as the campaigns (src/plugins/campaigns/api/campaigns.ts), so saving a campaign clears this too
const loadSales = tenantCache(
  async () => {
    const c = schema.campaigns;
    return getDb()
      .select({ id: c.id, percent: c.salePercent, amountOre: c.saleAmountOre, scope: c.saleScope, target: c.saleTarget, startsOn: c.startsOn, endsOn: c.endsOn })
      .from(c)
      .where(and(eq(c.kind, "sale"), eq(c.published, true)));
  },
  ["sales"],
  { revalidate: 300, tags: ["campaigns"] }
);

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(new Date());

/** The sales running today; none without a database, or before the columns are there */
export async function activeSales(): Promise<Sale[]> {
  if (!hasDatabase()) return [];
  const day = today();
  const rows = await loadSales().catch(() => []);
  return rows
    .filter((r) => (!r.startsOn || r.startsOn <= day) && (!r.endsOn || r.endsOn >= day) && SALE_SCOPES.includes(r.scope as SaleScope))
    .map((r) => ({ id: r.id, percent: r.percent, amountOre: r.amountOre, scope: r.scope as SaleScope, target: r.target }));
}

/** A price in øre with today's best sale, or as it is */
export function withSale(priceOre: number, product: SaleProduct, sales: Sale[]): number {
  return sales.length ? (bestSale(priceOre, product, sales)?.priceOre ?? priceOre) : priceOre;
}
