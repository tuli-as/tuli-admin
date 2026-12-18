import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Admin access to the catalog (includes hidden products). Prices here are in øre,
// exactly as stored; the forms convert to/from kroner.

export type AdminProduct = typeof schema.products.$inferSelect & {
  variants: (typeof schema.productVariants.$inferSelect)[];
};

export async function listAdminProducts(): Promise<AdminProduct[]> {
  const db = getDb();
  const [products, variants] = await Promise.all([
    db.select().from(schema.products).orderBy(desc(schema.products.updatedAt)),
    db.select().from(schema.productVariants).orderBy(asc(schema.productVariants.position)),
  ]);
  return products.map((p) => ({ ...p, variants: variants.filter((v) => v.productId === p.id) }));
}

/** One row in the product list (Admin → Produkter): only what the list shows */
export interface ProductListRow {
  id: number;
  name: string;
  slug: string;
  brandSlug: string | null;
  image: string | null;
  priceOre: number;
  inStock: boolean;
  stock: number | null;
  published: boolean;
  variants: number;
}

/**
 * The product list without descriptions, ingredients and SEO texts, and with the number of variants
 * counted by the database. listAdminProducts loads all of it for every product (2026-11-21).
 */
export async function listProductRows(): Promise<ProductListRow[]> {
  const p = schema.products;
  return getDb()
    .select({
      id: p.id,
      name: p.name,
      slug: p.slug,
      brandSlug: p.brandSlug,
      image: sql<string | null>`${p.images}[1]`,
      priceOre: p.priceOre,
      inStock: p.inStock,
      stock: p.stock,
      published: p.published,
      variants: sql<number>`(select count(*) from ${schema.productVariants} v where v.product_id = ${p.id})::int`,
    })
    .from(p)
    .orderBy(desc(p.updatedAt));
}

export async function getAdminProduct(id: number): Promise<AdminProduct | null> {
  const db = getDb();
  const [product] = await db.select().from(schema.products).where(eq(schema.products.id, id));
  if (!product) return null;
  const variants = await db
    .select()
    .from(schema.productVariants)
    .where(eq(schema.productVariants.productId, id))
    .orderBy(asc(schema.productVariants.position));
  return { ...product, variants };
}

export async function listAdminCategories() {
  return getDb().select().from(schema.categories).orderBy(asc(schema.categories.position));
}

export async function listAdminBrands() {
  return getDb().select().from(schema.brands).orderBy(asc(schema.brands.name));
}

/** Product is effectively out of stock (tracked stock at 0, or marked unavailable). */
export function isSoldOut(p: Pick<AdminProduct, "inStock" | "stock">): boolean {
  return p.stock != null ? p.stock <= 0 : !p.inStock;
}

/** Tracked stock at or below this is shown as "lavt lager" */
export const LOW_STOCK = 3;
