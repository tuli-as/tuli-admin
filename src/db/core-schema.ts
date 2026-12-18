import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  uuid,
  jsonb,
  primaryKey,
  date,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Tables that belong to the core, not to a plugin: who has access, the employees, settings, visits,
// the app's devices, and the keys and log for assistants (docs/plugins.md, fase 5). Re-exported from
// src/db/schema.ts, so code imports every table from "@/db/schema" as before.

// People with access to /admin, managed from the admin itself. The e-mails in the
// ADMIN_EMAILS environment variable are owners: always admins, and cannot be removed here.
export const adminUsers = pgTable("admin_users", {
  email: text("email").primaryKey(),
  addedBy: text("added_by").notNull().default(""),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  /**
   * What the person does in the business (src/lib/auth/roles.ts, Ryan 2026-11-29): «admin», «ansatt»,
   * «nettside» or «regnskap». Everyone given access before roles existed is «admin», as before.
   */
  role: text("role").notNull().default("admin"),
  /** The areas they may open, when it is not the role's own set (some taken away or given); null = the role's */
  areas: text("areas").array(),
});

// Customers imported from the old Shopify store (customers_export.csv). Kept to a minimum:
// no addresses or phone numbers. acceptsMarketing = they signed up for the newsletter /
// customer club on Shopify; they join the club automatically if they create an account.
export const legacyCustomers = pgTable("legacy_customers", {
  email: text("email").primaryKey(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  acceptsMarketing: boolean("accepts_marketing").notNull().default(false),
  totalOrders: integer("total_orders").notNull().default(0),
  totalSpentOre: integer("total_spent_ore").notNull().default(0),
  shopifyCustomerId: text("shopify_customer_id").notNull().default(""),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
});

// Small settings the app keeps for itself, e.g. the secret Vipps signs its webhooks with
// (only known when the webhook is registered).
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Anonymous visit statistics per day, like productStats (and like the old shops): no cookies,
// nothing stored in the browser, no IP address. kind "page" = a page (views, and visits that started
// there), "source" = where visits came from, "device" = mobile, PC or tablet, "country" = ISO code,
// "city" = "Oslo|NO" (as Vercel estimates them from the IP address, which is not stored).
// Read by Tuli admin → Kundestatistikk through the read-only role tuli_stats.
export const visitStats = pgTable(
  "visit_stats",
  {
    /** Day in Norway */
    day: date("day").notNull(),
    kind: text("kind").$type<"page" | "source" | "device" | "country" | "city">().notNull(),
    key: text("key").notNull(),
    views: integer("views").notNull().default(0),
    visits: integer("visits").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind, t.key] })]
);

/** Someone customers can book: a practitioner. Not a login; staff log in as admin users. */
export const staff = pgTable("staff", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Shown to customers, e.g. "Sykepleier" */
  title: text("title").notNull().default(""),
  email: text("email").notNull().default(""),
  /** Column colour in the calendar (hex); empty = default */
  color: text("color").notNull().default(""),
  /** A photo shown to customers when they choose this person (Vercel Blob or a link); empty = the initial */
  image: text("image").notNull().default(""),
  /** A few words about the person for customers (Ryan 2026-11-30) */
  bio: text("bio").notNull().default(""),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
  /**
   * How the working hours are set: «uke» = the same hours every week (staff_hours); «vakter» = own
   * dates and times (staff_shifts), for people whose hours change from week to week (a clinic, 2026-11-30)
   */
  schedule: text("schedule").notNull().default("uke"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Phones logged in to the admin with the Tuli app (docs/mobilapp.md, Ryan 2026-11-29). One row per
 * phone and person: the app session (cookie «tuli-app», src/lib/app/pass.ts) only holds while its row
 * is here, so logging out (or «Logg ut av alle enheter») deletes the row. The push token is for the
 * notifications (src/lib/push); never in the register, never shared between businesses.
 */
export const appEnheter = pgTable(
  "app_enheter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    /** «ios» or «android» */
    platform: text("platform").notNull().default(""),
    /** Expo push token (ExponentPushToken[…]); null until the phone has said yes to notifications */
    pushToken: text("push_token"),
    /** The kinds of notifications the person has turned off on this phone (ordre, time, gavekort, kurs, kunde) */
    varslerAv: text("varsler_av").array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("app_enheter_email_idx").on(t.email)]
);

// Keys for AI assistants (MCP) and, later, the API for the business's own website (docs/mcp.md, Ryan
// 2026-12-08). Only the SHA-256 of the key is kept; the key itself is shown once when it is made. A key
// belongs to this business's database alone, so it can never open another business. It acts for the
// person who made it: never more than their own areas (src/lib/auth/roles.ts), checked again on each use.
export const apiNokler = pgTable("api_nokler", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** What the owner calls it («Claude på kontoret») */
  navn: text("navn").notNull(),
  /** SHA-256 of the whole key, hex */
  hash: text("hash").notNull().unique(),
  /** The start of the key («tuli_ab12»), so it can be recognised in the list */
  prefiks: text("prefiks").notNull(),
  /** What it may do (src/lib/api/scopes.ts): «timer:les», «timer:endre», «salg:les», «kunder:les» */
  tilganger: text("tilganger").array().notNull().default(sql`'{}'::text[]`),
  /** The admin who made it, lower case; the key has at most their access */
  lagetAv: text("laget_av").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sistBrukt: timestamp("sist_brukt", { withTimezone: true }),
  /** Taken back: the key no longer works */
  trukketAt: timestamp("trukket_at", { withTimezone: true }),
});

// What an assistant did with a key: the tool, whether it went through, and the ids it touched. Never
// names, e-mail addresses, phone numbers, gift card codes or free text (src/lib/api/log.ts).
export const agentLogg = pgTable(
  "agent_logg",
  {
    id: serial("id").primaryKey(),
    nokkelId: uuid("nokkel_id")
      .notNull()
      .references(() => apiNokler.id, { onDelete: "cascade" }),
    verktoy: text("verktoy").notNull(),
    ok: boolean("ok").notNull(),
    /** A short reason when it did not go through («ikke ledig», «mangler tilgang») */
    feil: text("feil").notNull().default(""),
    /** The ids touched: { timeId: 12 }, { ordreId: 40 } */
    ider: jsonb("ider").$type<Record<string, number | string>>().notNull().default({}),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("agent_logg_nokkel_idx").on(t.nokkelId, t.at)]
);

// Not used any more: the text and photos of an old page made by hand, which is now an ordinary page
// (settings.content). Every business has the table, so it stays here, or the next migration would drop it.
export const sitePages = pgTable("site_pages", {
  slug: text("slug").primaryKey(),
  content: jsonb("content").notNull(),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
