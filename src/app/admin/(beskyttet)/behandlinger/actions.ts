"use server";

import { redirect } from "next/navigation";
import { and, asc, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { TREATMENTS_TAG } from "@/lib/treatments";
import { parseDetail, parsePrices } from "@/lib/admin/treatment-parse";
import { slugify } from "@/lib/utils";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/lib/treatment-theme";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";
import { getWords } from "@/lib/tenant/get-words";
import { priceRows } from "@/plugins/booking/api";
import { journalFixedDataChange, serviceSnapshot } from "@/lib/kasse/fixed-data";
import type { AdminUser } from "@/lib/auth/admin";
import type { PriceGroup } from "@/lib/treatment-types";

export interface TreatmentFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

async function refresh(slug?: string) {
  await updateTenantTag(TREATMENTS_TAG);
  await revalidateSitePath("/behandlinger");
  if (slug) await revalidateSitePath(`/behandlinger/${slug}`);
  // Campaign cards show treatment names and categories
  await revalidateSitePath("/");
  await revalidateSitePath("/kampanjer/behandlinger");
  await revalidateSitePath("/admin/behandlinger");
}

async function uniqueSlug(base: string, exceptId?: number): Promise<string> {
  const db = getDb();
  let slug = base || "behandling";
  for (let i = 2; ; i++) {
    const clash = await db
      .select({ id: schema.treatments.id })
      .from(schema.treatments)
      .where(exceptId ? and(eq(schema.treatments.slug, slug), ne(schema.treatments.id, exceptId)) : eq(schema.treatments.slug, slug));
    if (!clash.length) return slug;
    slug = `${base}-${i}`;
  }
}

/** The value of «+ Ny kategori» in the form's list */
const NEW_CATEGORY = "__ny";

/** The category with this name: the one that exists, or a new one at the end. Its slug, or null without a name. */
async function categoryNamed(name: string): Promise<string | null> {
  if (!name) return null;
  const db = getDb();
  const slug = slugify(name) || "kategori";
  const [existing] = await db.select({ slug: schema.treatmentCategories.slug }).from(schema.treatmentCategories).where(eq(schema.treatmentCategories.slug, slug));
  if (existing) return existing.slug;
  const all = await db.select({ position: schema.treatmentCategories.position }).from(schema.treatmentCategories);
  await db.insert(schema.treatmentCategories).values({ name, shortName: "", intro: "", color: "", icon: "", slug, position: Math.max(-1, ...all.map((c) => c.position)) + 1 });
  return slug;
}

/**
 * The bookable choices made from a treatment's prices follow when the prices are changed here (simulering
 * 2026-12-01: a salon changed Dameklipp to 650 kr under Tjenester, and customers were still asked 690 kr). A
 * choice follows its price row when it still has that row's name and price; one the business has given its own
 * price or name under Timebestilling is left as it is.
 */
async function followPrices(id: number, before: { name: string; prices: unknown; duration: string }, after: { name: string; prices: PriceGroup[]; duration: string }, admin: AdminUser) {
  const old = priceRows({ name: before.name, prices: (before.prices ?? []) as PriceGroup[], duration: before.duration });
  const now = priceRows(after);
  if (old.length !== now.length) return;
  const db = getDb();
  const services = await db.select().from(schema.bookingServices).where(eq(schema.bookingServices.treatmentId, id));
  for (const [i, row] of old.entries()) {
    const next = now[i];
    if (row.name === next.name && row.legacyName === next.legacyName && row.price === next.price) continue;
    for (const sv of services) {
      const legacy = sv.name === row.legacyName && sv.name !== row.name;
      if ((sv.name !== row.name && !legacy) || sv.priceOre !== Math.round(row.price * 100)) continue;
      const before = await serviceSnapshot(sv.id);
      await db
        .update(schema.bookingServices)
        .set({ name: legacy ? next.legacyName : next.name, priceOre: Math.round(next.price * 100), updatedAt: new Date() })
        .where(eq(schema.bookingServices.id, sv.id));
      await journalFixedDataChange(before, await serviceSnapshot(sv.id), admin);
    }
  }
}

export async function saveTreatment(_prev: TreatmentFormState, formData: FormData): Promise<TreatmentFormState> {
  const admin = await requireAdmin("/admin/behandlinger");
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const name = text(formData, "name", 120);
  if (!name) return { error: `Skriv inn navnet på ${(await getWords()).theService}.` };
  let categorySlug = text(formData, "categorySlug", 80);
  // A new category made from the form itself: a new business has none yet (simulering 2026-11-28)
  if (categorySlug === NEW_CATEGORY) {
    const made = await categoryNamed(text(formData, "newCategory", 80));
    if (typeof made !== "string" || !made) return { error: "Skriv inn navnet på den nye kategorien." };
    categorySlug = made;
  }
  const [category] = await db.select().from(schema.treatmentCategories).where(eq(schema.treatmentCategories.slug, categorySlug));
  if (!category) return { error: "Velg en kategori." };

  const prices = parsePrices(String(formData.get("prices") ?? "[]"));
  if (typeof prices === "string") return { error: prices };
  if (!prices.length) return { error: "Legg inn minst én pris." };

  const duration = text(formData, "duration", 60);
  const detail = parseDetail(formData, String(formData.get("sections") ?? "[]"), duration);
  if (typeof detail === "string") return { error: detail };

  const image = text(formData, "image", 500);
  if (image && !image.startsWith("https://")) return { error: "Bildet må være en https-adresse." };

  const values = {
    name,
    categorySlug,
    description: text(formData, "description", 400),
    duration,
    note: text(formData, "note", 300),
    prices,
    image,
    detail,
    published: formData.get("published") === "on",
    updatedAt: new Date(),
  };

  let slug: string;
  if (id) {
    const [existing] = await db.select().from(schema.treatments).where(eq(schema.treatments.id, id));
    if (!existing) return { error: `Fant ikke ${(await getWords()).theService}.` };
    slug = existing.slug; // keep the address, so links and Google keep working
    await db.update(schema.treatments).set(values).where(eq(schema.treatments.id, id));
    await followPrices(id, existing, { name, prices, duration }, admin);
  } else {
    slug = await uniqueSlug(slugify(name));
    const inCategory = await db.select({ position: schema.treatments.position }).from(schema.treatments).where(eq(schema.treatments.categorySlug, categorySlug));
    await db.insert(schema.treatments).values({ ...values, slug, position: Math.max(-1, ...inCategory.map((t) => t.position)) + 1 });
  }

  await refresh(slug);
  redirect("/admin/behandlinger?lagret=1");
}

export async function deleteTreatment(formData: FormData): Promise<void> {
  await requireAdmin("/admin/behandlinger");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [deleted] = await getDb().delete(schema.treatments).where(eq(schema.treatments.id, id)).returning({ slug: schema.treatments.slug });
  await refresh(deleted?.slug);
  redirect("/admin/behandlinger");
}

/** Moves a treatment up or down within its category */
export async function moveTreatment(formData: FormData): Promise<void> {
  await requireAdmin("/admin/behandlinger");
  const db = getDb();
  const id = Number(formData.get("id"));
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const [current] = await db.select().from(schema.treatments).where(eq(schema.treatments.id, id));
  if (!current) return;
  const siblings = await db
    .select({ id: schema.treatments.id })
    .from(schema.treatments)
    .where(eq(schema.treatments.categorySlug, current.categorySlug))
    .orderBy(asc(schema.treatments.position), asc(schema.treatments.name));
  const index = siblings.findIndex((t) => t.id === id);
  const target = index + direction;
  if (target < 0 || target >= siblings.length) return;
  [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
  await Promise.all(siblings.map((t, i) => db.update(schema.treatments).set({ position: i }).where(eq(schema.treatments.id, t.id))));
  await refresh();
}

export async function saveCategory(_prev: TreatmentFormState, formData: FormData): Promise<TreatmentFormState> {
  await requireAdmin("/admin/behandlinger");
  const db = getDb();
  const slug = text(formData, "slug", 80);
  const name = text(formData, "name", 80);
  if (!name) return { error: "Skriv inn navnet på kategorien." };
  const color = text(formData, "color", 20);
  const icon = text(formData, "icon", 20);
  if (color && !CATEGORY_COLORS[color]) return { error: "Velg en farge." };
  if (icon && !CATEGORY_ICONS[icon]) return { error: "Velg et ikon." };
  const values = { name, shortName: text(formData, "shortName", 40), intro: text(formData, "intro", 400), color, icon };
  if (slug) {
    await db.update(schema.treatmentCategories).set(values).where(eq(schema.treatmentCategories.slug, slug));
  } else {
    const newSlug = slugify(name);
    const [clash] = await db.select().from(schema.treatmentCategories).where(eq(schema.treatmentCategories.slug, newSlug));
    if (clash) return { error: "Det finnes allerede en kategori med dette navnet." };
    const all = await db.select({ position: schema.treatmentCategories.position }).from(schema.treatmentCategories);
    await db.insert(schema.treatmentCategories).values({ ...values, slug: newSlug, position: Math.max(-1, ...all.map((c) => c.position)) + 1 });
  }
  await refresh();
  return {};
}
