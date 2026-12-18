import "server-only";
import { cache } from "react";
import { asc } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import type { Treatment, TreatmentGroup } from "@/lib/treatment-types";
import { tenantCache } from "@/lib/tenant/cache";

// Clinic treatments, edited in Admin → Behandlinger. Read from the database (cached; admin
// changes clear the cache with updateTag(TREATMENTS_TAG)). Empty until the business has written its own.

export type { PriceGroup, PriceItem, Treatment, TreatmentDetail, TreatmentGroup } from "@/lib/treatment-types";
export { hasFromPrice, lowestPrice } from "@/lib/treatment-types";

export const TREATMENTS_TAG = "treatments";

type TreatmentRow = typeof schema.treatments.$inferSelect;
type CategoryRow = typeof schema.treatmentCategories.$inferSelect;

const loadRows = tenantCache(
  async () => {
    const db = getDb();
    const [categories, treatments] = await Promise.all([
      db.select().from(schema.treatmentCategories).orderBy(asc(schema.treatmentCategories.position)),
      db.select().from(schema.treatments).orderBy(asc(schema.treatments.position), asc(schema.treatments.name)),
    ]);
    return { categories, treatments };
  },
  ["treatment-rows"],
  // Changed only in the admin, which clears the cache straight away
  { revalidate: 86400, tags: [TREATMENTS_TAG] }
);

export function toTreatment(t: TreatmentRow): Treatment {
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    description: t.description,
    duration: t.duration || undefined,
    note: t.note || undefined,
    prices: t.prices,
    image: t.image || undefined,
    detail: t.detail ?? undefined,
    published: t.published,
  };
}

function toGroups(categories: CategoryRow[], treatments: TreatmentRow[], includeHidden: boolean): TreatmentGroup[] {
  return categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    shortName: c.shortName || c.name,
    intro: c.intro,
    color: c.color || undefined,
    icon: c.icon || undefined,
    treatments: treatments.filter((t) => t.categorySlug === c.slug && (includeHidden || t.published)).map(toTreatment),
  }));
}

/** Categories with their published treatments, in the admin's order. Empty categories are left out. */
export const getTreatmentGroups = cache(async (): Promise<TreatmentGroup[]> => {
  if (!hasDatabase()) return [];
  const { categories, treatments } = await loadRows();
  return toGroups(categories, treatments, false).filter((g) => g.treatments.length > 0);
});

export async function findTreatment(slug: string): Promise<{ treatment: Treatment; group: TreatmentGroup } | null> {
  for (const group of await getTreatmentGroups()) {
    const treatment = group.treatments.find((t) => t.slug === slug);
    if (treatment) return { treatment, group };
  }
  return null;
}

/** Treatments for select lists (campaign form): grouped, published only */
export async function treatmentOptions() {
  return (await getTreatmentGroups()).map((g) => ({
    group: g.name,
    options: g.treatments.map((t) => ({ slug: t.slug, name: t.name })),
  }));
}

/** For the admin: everything, including hidden treatments and empty categories, uncached */
export async function listTreatmentsForAdmin(): Promise<{ categories: CategoryRow[]; groups: TreatmentGroup[] }> {
  const db = getDb();
  const [categories, treatments] = await Promise.all([
    db.select().from(schema.treatmentCategories).orderBy(asc(schema.treatmentCategories.position)),
    db.select().from(schema.treatments).orderBy(asc(schema.treatments.position), asc(schema.treatments.name)),
  ]);
  return { categories, groups: toGroups(categories, treatments, true) };
}
