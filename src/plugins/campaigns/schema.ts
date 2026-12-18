import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// The tables owned by the campaigns plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Campaigns, managed in Admin → Kampanjer and shown in the home page carousel:
//   treatment – a treatment campaign (also listed on /kampanjer/behandlinger)
//   product   – one product from the shop, with its current price and "førpris"
//   shop      – "all offers in the shop": one card per product with a "førpris"
//   giftcard  – bonus on gift cards bought online: bonusOre for every bonusStepOre
// The table kept its first name (treatment_campaigns) when the other kinds were added.
export const CAMPAIGN_KINDS = ["treatment", "product", "shop", "giftcard", "sale"] as const;

export type CampaignKind = (typeof CAMPAIGN_KINDS)[number];

export const campaigns = pgTable("treatment_campaigns", {
  id: serial("id").primaryKey(),
  kind: text("kind").$type<CampaignKind>().notNull().default("treatment"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  /** Slug from src/lib/treatments.ts; empty for a campaign not tied to one treatment */
  treatmentSlug: text("treatment_slug").notNull().default(""),
  /** For kind "product" */
  productSlug: text("product_slug").notNull().default(""),
  /** Optional picture for the card (products use the product picture by default) */
  image: text("image").notNull().default(""),
  showOnHome: boolean("show_on_home").notNull().default(true),
  priceOre: integer("price_ore"),
  compareAtPriceOre: integer("compare_at_price_ore"),
  /** For kind "giftcard": the buyer gets bonusOre for every bonusStepOre (100 kr per 1 000 kr) */
  bonusOre: integer("bonus_ore"),
  bonusStepOre: integer("bonus_step_ore"),
  /**
   * For kind "sale" (Ryan 2026-11-28): a real discount on the shop's products while the campaign runs,
   * in percent or kroner off (one of them), on all products, a category, a brand or chosen products
   * (src/plugins/campaigns/api/sales.ts). The prices go back by themselves when it ends.
   */
  salePercent: integer("sale_percent"),
  saleAmountOre: integer("sale_amount_ore"),
  /** "alle", "kategori", "merke" or "varer" */
  saleScope: text("sale_scope").notNull().default(""),
  /** The category's or brand's slug, or the product ids separated by commas */
  saleTarget: text("sale_target").notNull().default(""),
  /** Short label on the card, e.g. "−20 %" */
  badge: text("badge").notNull().default(""),
  /** Dates (inclusive); empty = no limit */
  startsOn: text("starts_on").notNull().default(""),
  endsOn: text("ends_on").notNull().default(""),
  published: boolean("published").notNull().default(true),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
