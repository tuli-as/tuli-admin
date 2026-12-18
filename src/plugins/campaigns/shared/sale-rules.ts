// The rules of a sale on the shop's products (kind "sale" in Admin → Kampanjer, Ryan 2026-11-28). Pure
// code, so the shop, the cart and the tests use the same: which products a sale covers, and the price.

export type SaleScope = "alle" | "kategori" | "merke" | "varer";

export interface Sale {
  id: number;
  /** Percent off (1–90), or */
  percent: number | null;
  /** kroner off, in øre */
  amountOre: number | null;
  scope: SaleScope;
  /** The category's or brand's slug, or product ids separated by commas */
  target: string;
}

export interface SaleProduct {
  id: number | string;
  categorySlug?: string | null;
  brandSlug?: string | null;
}

export const SALE_SCOPES: SaleScope[] = ["alle", "kategori", "merke", "varer"];

export function coversProduct(sale: Sale, p: SaleProduct): boolean {
  switch (sale.scope) {
    case "alle":
      return true;
    case "kategori":
      return Boolean(sale.target) && p.categorySlug === sale.target;
    case "merke":
      return Boolean(sale.target) && p.brandSlug === sale.target;
    case "varer":
      return sale.target.split(",").map((x) => x.trim()).includes(String(p.id));
  }
}

/** A price after one sale, in øre: whole kroner, never below 1 kr; null when the sale gives nothing */
export function salePrice(priceOre: number, sale: Pick<Sale, "percent" | "amountOre">): number | null {
  if (priceOre <= 100) return null;
  let next: number;
  if (sale.percent && sale.percent > 0) next = Math.round((priceOre * (100 - Math.min(sale.percent, 90))) / 100 / 100) * 100;
  else if (sale.amountOre && sale.amountOre > 0) next = priceOre - sale.amountOre;
  else return null;
  next = Math.max(100, next);
  return next < priceOre ? next : null;
}

/** The lowest price the running sales give a product, and which sale gave it; null when none covers it */
export function bestSale(priceOre: number, product: SaleProduct, sales: Sale[]): { priceOre: number; saleId: number } | null {
  let best: { priceOre: number; saleId: number } | null = null;
  for (const sale of sales) {
    if (!coversProduct(sale, product)) continue;
    const price = salePrice(priceOre, sale);
    if (price != null && (!best || price < best.priceOre)) best = { priceOre: price, saleId: sale.id };
  }
  return best;
}

/** The badge for a sale: «−20 %» or «−100 kr» */
export function saleBadge(sale: Pick<Sale, "percent" | "amountOre">): string {
  if (sale.percent) return `−${sale.percent} %`;
  if (sale.amountOre) return `−${new Intl.NumberFormat("nb-NO").format(Math.round(sale.amountOre / 100))} kr`;
  return "";
}
