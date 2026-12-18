import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// The tables owned by the discountCodes plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Discount codes, typed in the cart and used with both Stripe and Vipps. Managed in
// Admin → Rabattkoder. A code takes either a percentage or an amount off the items (not shipping).
export const discountCodes = pgTable("discount_codes", {
  /** What the customer types, stored in capitals, e.g. LINDE10 */
  code: text("code").primaryKey(),
  description: text("description").notNull().default(""),
  percentOff: integer("percent_off"),
  amountOffOre: integer("amount_off_ore"),
  /** Only for a customer's first order here; needs them logged in so we can check */
  firstOrderOnly: boolean("first_order_only").notNull().default(false),
  /** Only for members of the customer club (logged in) */
  membersOnly: boolean("members_only").notNull().default(false),
  minSubtotalOre: integer("min_subtotal_ore").notNull().default(0),
  /** Most paid orders that can use it in total; null = no limit */
  maxRedemptions: integer("max_redemptions"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
