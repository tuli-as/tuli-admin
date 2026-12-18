"use server";

import { redirect } from "next/navigation";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { CATALOG_TAG } from "../../../api/catalog";
import { slugify } from "@/lib/utils";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";

// Categories and brands, managed under Admin → Produkter. The address (slug) is made from the
// name when created and stays the same after, so links and Google keep working.

export interface CatalogFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

/** Where a category goes in the shop: under Ansikt or Kropp, or "" for a tab of its own (like Makeup) */
const GROUPS = ["Ansikt", "Kropp", ""];

async function refresh() {
  await updateTenantTag(CATALOG_TAG);
  await revalidateSitePath("/", "layout");
}

async function freeSlug(table: typeof schema.categories | typeof schema.brands, base: string): Promise<string> {
  const db = getDb();
  let slug = base || "uten-navn";
  for (let i = 2; ; i++) {
    const [clash] = await db.select({ slug: table.slug }).from(table).where(eq(table.slug, slug));
    if (!clash) return slug;
    slug = `${base}-${i}`;
  }
}

const imageOrError = (value: string) => (value && !value.startsWith("https://") ? null : value);

// Categories

export async function saveCategory(_prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> {
  await requireAdmin("/admin/produkter");
  const db = getDb();
  const existing = text(formData, "existing", 80);
  const name = text(formData, "name", 60);
  if (!name) return { error: "Skriv inn et navn." };
  const image = imageOrError(text(formData, "image", 500));
  if (image === null) return { error: "Bildet må være en https-adresse." };
  const values = { name, description: text(formData, "description", 600), image };

  if (existing) {
    const group = text(formData, "group", 20);
    if (!GROUPS.includes(group)) return { error: "Velg hvor kategorien skal vises." };
    await db.update(schema.categories).set({ ...values, parentCategory: group }).where(eq(schema.categories.slug, existing));
  } else {
    const group = text(formData, "group", 20);
    if (!GROUPS.includes(group)) return { error: "Velg hvor kategorien skal vises." };
    const slug = await freeSlug(schema.categories, slugify(name));
    const [{ last }] = await db.select({ last: sql<number>`coalesce(max(${schema.categories.position}), 0)::int` }).from(schema.categories);
    await db.insert(schema.categories).values({ ...values, slug, parentCategory: group, position: last + 1 });
  }
  await refresh();
  redirect("/admin/produkter/kategorier?lagret=1");
}

/** Up or down within its group (the order in the shop navigation) */
export async function moveCategory(formData: FormData): Promise<void> {
  await requireAdmin("/admin/produkter");
  const db = getDb();
  const slug = text(formData, "slug", 80);
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const [current] = await db.select().from(schema.categories).where(eq(schema.categories.slug, slug));
  if (!current) return;
  const siblings = await db
    .select({ slug: schema.categories.slug })
    .from(schema.categories)
    .where(eq(schema.categories.parentCategory, current.parentCategory))
    .orderBy(asc(schema.categories.position));
  const index = siblings.findIndex((c) => c.slug === slug);
  const target = index + direction;
  if (target < 0 || target >= siblings.length) return;
  [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
  // Keep the group's positions where they were, just in the new order
  const positions = (
    await db.select({ position: schema.categories.position }).from(schema.categories).where(eq(schema.categories.parentCategory, current.parentCategory)).orderBy(asc(schema.categories.position))
  ).map((r) => r.position);
  await Promise.all(siblings.map((c, i) => db.update(schema.categories).set({ position: positions[i] }).where(eq(schema.categories.slug, c.slug))));
  await refresh();
}

export async function deleteCategory(_prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> {
  await requireAdmin("/admin/produkter");
  const db = getDb();
  const slug = text(formData, "slug", 80);
  const moveTo = text(formData, "moveTo", 80);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.products).where(eq(schema.products.categorySlug, slug));
  if (n > 0) {
    if (!moveTo || moveTo === slug) return { error: `Kategorien har ${n} produkter. Velg hvor de skal flyttes.` };
    await db.update(schema.products).set({ categorySlug: moveTo, updatedAt: new Date() }).where(eq(schema.products.categorySlug, slug));
  }
  await db.delete(schema.categories).where(eq(schema.categories.slug, slug));
  await refresh();
  redirect("/admin/produkter/kategorier");
}

// Brands

export async function saveBrand(_prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> {
  await requireAdmin("/admin/produkter");
  const db = getDb();
  const existing = text(formData, "existing", 80);
  const name = text(formData, "name", 80);
  if (!name) return { error: "Skriv inn et navn." };
  const logo = imageOrError(text(formData, "logo", 500));
  if (logo === null) return { error: "Logoen må være en https-adresse." };
  const values = { name, description: text(formData, "description", 1200), logo };

  if (existing) {
    await db.update(schema.brands).set(values).where(eq(schema.brands.slug, existing));
  } else {
    const [clash] = await db.select({ slug: schema.brands.slug }).from(schema.brands).where(sql`lower(${schema.brands.name}) = ${name.toLowerCase()}`);
    if (clash) return { error: `Merket «${name}» finnes allerede.` };
    await db.insert(schema.brands).values({ ...values, slug: await freeSlug(schema.brands, slugify(name)) });
  }
  await refresh();
  redirect("/admin/produkter/merker?lagret=1");
}

export async function deleteBrand(_prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> {
  await requireAdmin("/admin/produkter");
  const db = getDb();
  const slug = text(formData, "slug", 80);
  const moveTo = text(formData, "moveTo", 80);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.products).where(eq(schema.products.brandSlug, slug));
  if (n > 0) {
    if (!moveTo || moveTo === slug) return { error: `Merket har ${n} produkter. Velg et annet merke, eller «Uten merke».` };
    await db
      .update(schema.products)
      .set({ brandSlug: moveTo === "-" ? null : moveTo, updatedAt: new Date() })
      .where(eq(schema.products.brandSlug, slug));
  }
  await db.delete(schema.brands).where(eq(schema.brands.slug, slug));
  await refresh();
  redirect("/admin/produkter/merker");
}
