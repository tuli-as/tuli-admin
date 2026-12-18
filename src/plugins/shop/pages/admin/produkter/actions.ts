"use server";

import { CATALOG_TAG } from "../../../api/catalog";
import { VAT_RATE, VAT_RATES } from "@/lib/vat";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { journalFixedDataChange, productSnapshot } from "@/lib/kasse/fixed-data";
import { parseKronerToOre } from "@/lib/admin/money";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";

export interface ProductFormState {
  error?: string;
  saved?: boolean;
}

interface VariantInput {
  /** Existing variant id; missing for new variants */
  id?: number;
  name: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  inStock: boolean;
  weight?: string;
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
/** A whole number from 1 to max, null when empty, NaN when it is not one */
const whole = (value: string | undefined, max: number): number | null => {
  const v = (value ?? "").trim().replace(/\s/g, "");
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= max ? n : NaN;
};
const hex = (value: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : fallback);

/** A short line under the name, the sticker, the facts and the colours, as the form sent them */
function looksOf(formData: FormData) {
  let facts: { label: string; value: string }[] = [];
  try {
    const raw = JSON.parse(String(formData.get("facts") || "[]")) as unknown;
    if (Array.isArray(raw))
      facts = raw
        .map((f) => ({ label: String((f as { label?: unknown })?.label ?? "").trim().slice(0, 40), value: String((f as { value?: unknown })?.value ?? "").trim().slice(0, 300) }))
        .filter((f) => f.label && f.value)
        .slice(0, 8);
  } catch {}
  return {
    tagline: text(formData, "tagline").slice(0, 160),
    badge: text(formData, "badge")
      .split("\n")
      .map((l) => l.trim().slice(0, 24))
      .filter(Boolean)
      .slice(0, 3),
    facts,
    color: hex(text(formData, "color"), "#F7F1E3"),
    inkColor: hex(text(formData, "inkColor"), "#1F1410"),
  };
}

function parseStock(input: string): number | null | "invalid" {
  if (!input.trim()) return null;
  const n = Number(input);
  return Number.isInteger(n) && n >= 0 ? n : "invalid";
}

/** Create (no id) or update a product from the admin form. */
export async function saveProduct(_prev: ProductFormState, formData: FormData): Promise<ProductFormState> {
  const admin = await requireAdmin("/admin/produkter");
  const db = getDb();

  const id = Number(formData.get("id")) || null;
  // The cash register journals changes to prices, MVA rates and names (kassasystemforskrifta § 2-7 (3))
  const before = await productSnapshot(id);
  const name = text(formData, "name");
  const slug = text(formData, "slug");
  if (!name) return { error: "Produktet må ha et navn." };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    return { error: "Produktnavnet må inneholde minst én bokstav eller ett tall." };
  }

  const [taken] = await db
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(id ? and(eq(schema.products.slug, slug), ne(schema.products.id, id)) : eq(schema.products.slug, slug));
  if (taken) return { error: "Det finnes allerede et produkt med dette navnet. Velg et litt annet navn." };

  // Variants
  let variants: VariantInput[] = [];
  try {
    variants = JSON.parse(String(formData.get("variants") || "[]"));
  } catch {
    return { error: "Kunne ikke lese variantene." };
  }
  const variantRows = [];
  for (const [i, v] of variants.entries()) {
    if (!v.name.trim()) return { error: `Variant ${i + 1} mangler navn.` };
    // Empty: no price yet, shown as «På forespørsel» and cannot be bought (Ryan 2026-11-26)
    const priceOre = v.price.trim() ? parseKronerToOre(v.price) : null;
    if (Number.isNaN(priceOre)) return { error: `Ugyldig pris på varianten «${v.name}».` };
    const compareOre = parseKronerToOre(v.compareAtPrice);
    if (Number.isNaN(compareOre)) return { error: `Ugyldig førpris på varianten «${v.name}».` };
    const stock = parseStock(v.stock);
    if (stock === "invalid") return { error: `Lagerantall på «${v.name}» må være et helt tall.` };
    const weightGrams = whole(v.weight, 100_000);
    if (Number.isNaN(weightGrams)) return { error: `Vekten på «${v.name}» må være et helt antall gram.` };
    variantRows.push({
      id: typeof v.id === "number" ? v.id : undefined,
      name: v.name.trim(),
      priceOre,
      compareAtPriceOre: compareOre,
      stock,
      inStock: priceOre != null && (stock != null ? stock > 0 : v.inStock),
      ...(v.weight !== undefined ? { weightGrams } : {}),
      position: i,
    });
  }

  // Price and stock: with variants, the product shows the lowest variant price
  let priceOre = parseKronerToOre(text(formData, "price"));
  let compareAtPriceOre = parseKronerToOre(text(formData, "compareAtPrice"));
  let stock = parseStock(text(formData, "stock"));
  let inStock = formData.get("inStock") === "on";

  if (variantRows.length > 0) {
    // The lowest price among those that have one; none = not for sale yet
    const priced = variantRows.filter((v): v is typeof v & { priceOre: number } => v.priceOre != null);
    const cheapest = priced.length ? priced.reduce((a, b) => (b.priceOre < a.priceOre ? b : a)) : null;
    priceOre = cheapest?.priceOre ?? 0;
    compareAtPriceOre = cheapest?.compareAtPriceOre ?? null;
    stock = null;
    inStock = variantRows.some((v) => v.inStock);
  } else {
    if (priceOre == null || Number.isNaN(priceOre)) return { error: "Skriv inn en gyldig pris, f.eks. 1190 eller 371,25." };
    if (Number.isNaN(compareAtPriceOre)) return { error: "Førprisen er ugyldig." };
    if (stock === "invalid") return { error: "Lagerantall må være et helt tall (eller tomt)." };
    if (stock != null) inStock = stock > 0;
  }
  if (compareAtPriceOre != null && compareAtPriceOre <= priceOre!) compareAtPriceOre = null;

  // Packed weight and size, for the shipping (Ryan 2026-11-29); only when the form has the fields
  const shipping: { weightGrams?: number | null; lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null } = {};
  if (formData.has("weight")) {
    const [weightGrams, lengthCm, widthCm, heightCm] = [whole(text(formData, "weight"), 100_000), whole(text(formData, "length"), 300), whole(text(formData, "width"), 300), whole(text(formData, "height"), 300)];
    if (Number.isNaN(weightGrams)) return { error: "Vekten må være et helt antall gram, f.eks. 350." };
    if ([lengthCm, widthCm, heightCm].some((x) => Number.isNaN(x))) return { error: "Størrelsen må være hele centimeter, opptil 300." };
    Object.assign(shipping, { weightGrams, lengthCm, widthCm, heightCm });
  }

  const values = {
    ...shipping,
    slug,
    name,
    shortDescription: text(formData, "shortDescription"),
    description: text(formData, "description"),
    ingredients: text(formData, "ingredients"),
    howToUse: text(formData, "howToUse"),
    priceOre: priceOre!,
    compareAtPriceOre,
    images: text(formData, "images")
      .split("\n")
      .map((url) => url.trim())
      .filter(Boolean),
    categorySlug: text(formData, "categorySlug") || null,
    brandSlug: text(formData, "brandSlug") || null,
    stock: stock as number | null,
    inStock,
    published: formData.get("published") === "on",
    // In the showcase on the home page (Ryan 2026-11-26)
    ...(formData.has("tagline") ? { showInSorts: formData.get("showcase") === "on" } : {}),
    featured: formData.get("featured") === "on",
    vatRate: (VAT_RATES as readonly number[]).includes(Number(formData.get("vatRate"))) ? Number(formData.get("vatRate")) : VAT_RATE,
    // How it is shown in the shop (Ryan 2026-11-26): only when the form has the fields
    ...(formData.has("tagline") ? looksOf(formData) : {}),
    // Search engine texts are not edited in the admin; keep what is stored
    ...(formData.has("seoTitle") ? { seoTitle: text(formData, "seoTitle") } : {}),
    ...(formData.has("seoDescription") ? { seoDescription: text(formData, "seoDescription") } : {}),
  };

  let productId = id;
  if (id) {
    await db.update(schema.products).set({ ...values, updatedAt: sql`now()` }).where(eq(schema.products.id, id));
  } else {
    const [row] = await db.insert(schema.products).values(values).returning({ id: schema.products.id });
    productId = row.id;
  }

  // Keep variant ids stable (carts refer to them): update existing, insert new, delete removed
  const existing = await db
    .select({ id: schema.productVariants.id })
    .from(schema.productVariants)
    .where(eq(schema.productVariants.productId, productId!));
  const keep = new Set(variantRows.map((v) => v.id).filter((v): v is number => v != null));
  for (const { id: removedId } of existing.filter((v) => !keep.has(v.id))) {
    await db.delete(schema.productVariants).where(eq(schema.productVariants.id, removedId));
  }
  for (const { id: variantId, ...variant } of variantRows) {
    if (variantId != null && existing.some((v) => v.id === variantId)) {
      await db.update(schema.productVariants).set(variant).where(eq(schema.productVariants.id, variantId));
    } else {
      await db.insert(schema.productVariants).values({ ...variant, productId: productId! });
    }
  }

  await journalFixedDataChange(before, await productSnapshot(productId), admin);
  await updateTenantTag(CATALOG_TAG);
  await revalidateSitePath("/", "layout");
  if (!id) redirect(`/admin/produkter/${productId}?ny=1`);
  return { saved: true };
}

export async function deleteProduct(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/produkter");
  const id = Number(formData.get("id"));
  if (!id) return;
  const before = await productSnapshot(id);
  await getDb().delete(schema.products).where(eq(schema.products.id, id));
  await journalFixedDataChange(before, {}, admin);
  await updateTenantTag(CATALOG_TAG);
  await revalidateSitePath("/", "layout");
  redirect("/admin/produkter?slettet=1");
}

/** Quick stock update from the product list (products without variants). Empty = not tracked. */
export async function setProductStock(id: number, value: string): Promise<{ error?: string; stock?: number | null }> {
  await requireAdmin("/admin/produkter");
  const stock = value.trim() === "" ? null : Number(value);
  if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return { error: "Lager må være et helt tall." };

  const db = getDb();
  const [product] = await db
    .select({ inStock: schema.products.inStock })
    .from(schema.products)
    .where(eq(schema.products.id, id));
  if (!product) return { error: "Fant ikke produktet." };

  await db
    .update(schema.products)
    .set({ stock, inStock: stock === null ? product.inStock : stock > 0, updatedAt: sql`now()` })
    .where(eq(schema.products.id, id));
  await updateTenantTag(CATALOG_TAG);
  await revalidateSitePath("/", "layout");
  return { stock };
}
