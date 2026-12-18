import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  jsonb,
} from "drizzle-orm/pg-core";
import type { PriceGroup, TreatmentDetail } from "@/lib/treatment-types";

// The tables owned by the treatments plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Clinic treatments, edited in Admin → Behandlinger. Prices are whole kroner (they are shown,
// not charged here – booking and payment happen in the clinic's booking system).
export const treatmentCategories = pgTable("treatment_categories", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  /** Short label for cards and chips */
  shortName: text("short_name").notNull().default(""),
  intro: text("intro").notNull().default(""),
  /** Keys from CATEGORY_COLORS / CATEGORY_ICONS in src/lib/treatment-theme.ts; empty = default */
  color: text("color").notNull().default(""),
  icon: text("icon").notNull().default(""),
  position: integer("position").notNull().default(0),
});

export const treatments = pgTable(
  "treatments",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    categorySlug: text("category_slug")
      .notNull()
      .references(() => treatmentCategories.slug, { onUpdate: "cascade" }),
    name: text("name").notNull(),
    /** Short text for the list of treatments */
    description: text("description").notNull().default(""),
    duration: text("duration").notNull().default(""),
    /** Small print under the prices, e.g. prescription fee */
    note: text("note").notNull().default(""),
    prices: jsonb("prices").$type<PriceGroup[]>().notNull().default([]),
    image: text("image").notNull().default(""),
    /** Page content: lead, facts, benefits and sections */
    detail: jsonb("detail").$type<TreatmentDetail | null>(),
    published: boolean("published").notNull().default(true),
    position: integer("position").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("treatments_category_idx").on(t.categorySlug)]
);
