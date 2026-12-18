import "server-only";
import { cache } from "react";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import type { Brand, Category, Product } from "@/types/product";
import { VAT_RATE } from "@/lib/vat";
import { tenantCache } from "@/lib/tenant/cache";
import { activeSales } from "@/plugins/campaigns/api/sales";
import { bestSale, type Sale } from "@/plugins/campaigns/shared/sale-rules";

// Shop catalog, from the business's database (empty without one). The catalog is small, so we load it
// once and filter in memory.
//
// The database rows are cached (tag "catalog"), so pages do not wait for the database on every
// visit (Neon sleeps when idle, and waking it takes a second or two). Admin changes clear the
// cache straight away with updateTag(CATALOG_TAG). See loadContent and loadLive below.

export const CATALOG_TAG = "catalog";

/** Automatic bestsellers: the top sellers of the last 90 days that sold at least this many */
const BESTSELLER_TOP = 12;
const BESTSELLER_MIN_SOLD = 3;

interface Catalog {
  products: Product[];
  categories: Category[];
  brands: Brand[];
}

const loadCatalog = cache(async (): Promise<Catalog> => {
  return hasDatabase() ? loadFromDatabase() : { products: [], categories: [], brands: [] };
});

// The database stores øre; the app works in NOK
const fromOre = (ore: number) => ore / 100;
const fromOreOrNull = (ore: number | null) => (ore == null ? null : ore / 100);

// The texts (descriptions, ingredients …) are most of the data and change only in the admin, which
// clears the cache straight away; so they are kept for a day. Stock and prices change with every
// sale, so those few columns are fetched every 5 minutes and laid over the texts. This keeps the
// database traffic small (Neon's free plan allows 5 GB a month).
const loadContent = tenantCache(
  async () => {
    const db = getDb();
    const [brandRows, categoryRows, productRows, variantRows] = await Promise.all([
      db.select().from(schema.brands),
      db.select().from(schema.categories).orderBy(asc(schema.categories.position)),
      db.select().from(schema.products),
      db.select().from(schema.productVariants).orderBy(asc(schema.productVariants.position)),
    ]);
    return { brandRows, categoryRows, productRows, variantRows };
  },
  ["catalog-content"],
  { revalidate: 86400, tags: [CATALOG_TAG] }
);

const loadLive = tenantCache(
  async () => {
    const db = getDb();
    const p = schema.products;
    const v = schema.productVariants;
    const [products, variants, topSellers] = await Promise.all([
      db
        .select({ id: p.id, stock: p.stock, inStock: p.inStock, published: p.published, priceOre: p.priceOre, compareAtPriceOre: p.compareAtPriceOre })
        .from(p),
      db.select({ id: v.id, stock: v.stock, inStock: v.inStock, priceOre: v.priceOre, compareAtPriceOre: v.compareAtPriceOre }).from(v),
      // The most sold in the last 90 days (paid, not cancelled), at least a few units each
      db
        .select({ productId: schema.orderItems.productId, sold: sql<number>`sum(${schema.orderItems.quantity})::int` })
        .from(schema.orderItems)
        .innerJoin(schema.orders, eq(schema.orders.id, schema.orderItems.orderId))
        .where(
          and(
            isNotNull(schema.orders.paidAt),
            ne(schema.orders.status, "cancelled"),
            sql`${schema.orders.paidAt} > now() - interval '90 days'`
          )
        )
        .groupBy(schema.orderItems.productId)
        .having(sql`sum(${schema.orderItems.quantity}) >= ${BESTSELLER_MIN_SOLD}`)
        .orderBy(sql`sum(${schema.orderItems.quantity}) desc`)
        .limit(BESTSELLER_TOP),
    ]);
    return { products, variants, topSellerIds: topSellers.map((t) => t.productId) };
  },
  ["catalog-live"],
  { revalidate: 300, tags: [CATALOG_TAG] }
);

async function loadRows() {
  const [content, live] = await Promise.all([loadContent(), loadLive()]);
  const liveProducts = new Map(live.products.map((x) => [x.id, x]));
  const liveVariants = new Map(live.variants.map((x) => [x.id, x]));
  return {
    brandRows: content.brandRows,
    categoryRows: content.categoryRows,
    // A product made after the texts were cached is not in them yet (the admin clears both, so rare)
    productRows: content.productRows.filter((r) => liveProducts.has(r.id)).map((r) => ({ ...r, ...liveProducts.get(r.id)! })),
    variantRows: content.variantRows.filter((r) => liveVariants.has(r.id)).map((r) => ({ ...r, ...liveVariants.get(r.id)! })),
    topSellerIds: live.topSellerIds,
  };
}

async function loadFromDatabase(): Promise<Catalog> {
  const { brandRows, categoryRows, productRows: cachedProducts, variantRows, topSellerIds } = await loadRows();
  const topSellers = new Set(topSellerIds);
  // The cache stores JSON, so dates come back as strings
  const productRows = cachedProducts.map((p) => ({ ...p, createdAt: new Date(p.createdAt), updatedAt: new Date(p.updatedAt) }));

  const brands: Brand[] = brandRows.map((b) => ({ id: b.slug, ...b }));
  const categories: Category[] = categoryRows.map((c) => ({ id: c.slug, order: c.position, ...c }));

  const products = productRows
    .filter((p) => p.published)
    .map((p) =>
      toProduct(
        {
          ...p,
          id: String(p.id),
          price: fromOre(p.priceOre),
          compareAtPrice: fromOreOrNull(p.compareAtPriceOre),
          bestseller: p.featured || topSellers.has(p.id),
        },
        variantRows
          // A size without a price ("På forespørsel") cannot be bought; only pages made for it
          // show it
          .filter((v): v is typeof v & { priceOre: number } => v.productId === p.id && v.priceOre != null)
          .map((v) => ({
            ...v,
            id: String(v.id),
            price: fromOre(v.priceOre),
            compareAtPrice: fromOreOrNull(v.compareAtPriceOre),
          })),
        categories,
        brands,
        // Sizes without a price: shown as «På forespørsel» (Ryan 2026-11-26)
        variantRows.filter((v) => v.productId === p.id && v.priceOre == null).map((v) => v.name)
      )
    );

  return { products: sortNewestFirst(withSales(products, await activeSales())), categories, brands };
}

/**
 * Today's sales laid over the prices (src/plugins/campaigns/api/sales.ts): the price goes down, and the price before
 * becomes the «førpris», so the cards show the offer like any other. Done after the cache, so a sale
 * starts and ends on its day.
 */
function withSales(products: Product[], sales: Sale[]): Product[] {
  if (!sales.length) return products;
  const ore = (kr: number) => Math.round(kr * 100);
  const offer = (price: number, before: number | undefined, p: Product) => {
    const best = bestSale(ore(price), { id: p.id, categorySlug: p.categorySlug, brandSlug: p.brandSlug }, sales);
    return best ? { price: best.priceOre / 100, compareAtPrice: Math.max(before ?? 0, price) } : { price, compareAtPrice: before };
  };
  return products.map((p) => ({
    ...p,
    ...offer(p.price, p.compareAtPrice, p),
    variants: p.variants.map((v) => ({ ...v, ...offer(v.price, v.compareAtPrice, p) })),
  }));
}

interface RawProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  shortDescription: string;
  price: number;
  compareAtPrice: number | null;
  images: string[];
  categorySlug: string | null;
  brandSlug: string | null;
  ingredients: string;
  howToUse: string;
  inStock: boolean;
  featured: boolean;
  /** Marked as bestseller in the admin, or among the most sold lately */
  bestseller?: boolean;
  /** MVA in percent (25, or 15 for food); missing = 25 */
  vatRate?: number;
  seoTitle: string;
  seoDescription: string;
  createdAt: Date;
  updatedAt: Date;
  tagline?: string;
  badge?: string[];
  facts?: { label: string; value: string }[];
  color?: string;
  inkColor?: string;
  position?: number;
  showInSorts?: boolean;
}

interface RawVariant {
  id: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
}

function toProduct(p: RawProduct, variants: RawVariant[], categories: Category[], brands: Brand[], onRequest: string[] = []): Product {
  const category = categories.find((c) => c.slug === p.categorySlug);
  const brand = brands.find((b) => b.slug === p.brandSlug);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    shortDescription: p.shortDescription,
    price: p.price,
    compareAtPrice: p.compareAtPrice ?? undefined,
    images: p.images,
    category: category?.name ?? "",
    categorySlug: p.categorySlug ?? "",
    parentCategory: category?.parentCategory ?? "",
    brand: brand?.name ?? "",
    brandSlug: p.brandSlug ?? "",
    ingredients: p.ingredients,
    howToUse: p.howToUse,
    variants: variants.map((v) => ({
      id: v.id,
      name: v.name,
      price: v.price,
      compareAtPrice: v.compareAtPrice ?? undefined,
      inStock: v.inStock,
    })),
    inStock: p.inStock,
    featured: p.featured,
    bestseller: p.bestseller ?? p.featured,
    vatRate: p.vatRate ?? VAT_RATE,
    seoTitle: p.seoTitle || p.name,
    seoDescription: p.seoDescription || p.shortDescription,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    tagline: p.tagline ?? "",
    badge: p.badge ?? [],
    facts: (p.facts ?? []).filter((f) => f && f.label?.trim() && f.value?.trim()),
    color: p.color || "#F7F1E3",
    inkColor: p.inkColor || "#1F1410",
    onRequest,
    position: p.position ?? 0,
    showcase: Boolean(p.showInSorts),
  };
}

/** Newest first, or in the business's own order when it has sorted them by hand (Ryan 2026-11-26) */
function sortNewestFirst(products: Product[]): Product[] {
  const byHand = products.some((p) => p.position !== 0);
  return [...products].sort((a, b) => (byHand ? a.position - b.position : 0) || b.createdAt.getTime() - a.createdAt.getTime());
}

// ---- Products ----

export async function getProducts(): Promise<Product[]> {
  return (await loadCatalog()).products;
}

export async function getFeaturedProducts(limit = 8): Promise<Product[]> {
  return (await getProducts()).filter((p) => p.featured).slice(0, limit);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  return (await getProducts()).find((p) => p.slug === slug) ?? null;
}

export async function getProductSlugs(): Promise<string[]> {
  return (await getProducts()).map((p) => p.slug);
}

export async function getProductsByCategory(categorySlug: string): Promise<Product[]> {
  return (await getProducts()).filter((p) => p.categorySlug === categorySlug);
}

export async function getProductsByBrand(brandSlug: string): Promise<Product[]> {
  return (await getProducts()).filter((p) => p.brandSlug === brandSlug);
}

// ---- Categories ----

export async function getCategories(): Promise<Category[]> {
  return (await loadCatalog()).categories;
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function getSubcategories(parentCategory: string): Promise<Category[]> {
  return (await getCategories()).filter((c) => c.parentCategory === parentCategory);
}

// ---- Brands ----

export async function getBrands(): Promise<Brand[]> {
  return (await loadCatalog()).brands;
}

export async function getBrandBySlug(slug: string): Promise<Brand | null> {
  return (await getBrands()).find((b) => b.slug === slug) ?? null;
}
