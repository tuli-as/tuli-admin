import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { orders } from "../shop/schema";

// The tables owned by the club plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Customer club. Joining means the customer gets the member benefits
// and offers by e-mail. The row is kept when someone leaves (leftAt), as a record of consent.

export const clubMembers = pgTable("club_members", {
  /** Neon Auth user id */
  userId: text("user_id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull().default(""),
  /** Where they joined: "registrering", "kundeklubb" or "konto" */
  source: text("source").notNull().default(""),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  leftAt: timestamp("left_at", { withTimezone: true }),
  /** Mobile number for offers by SMS, e.g. "+4791234567"; only used with smsConsentAt */
  phone: text("phone").notNull().default(""),
  /** When they said yes to offers by SMS (a separate consent); null = no */
  smsConsentAt: timestamp("sms_consent_at", { withTimezone: true }),
});

// Bonus for members: a ledger, one row per change, so the balance is the sum and every krone can
// be traced. Rules (how much, minimum, expiry) are set in Admin → Bonus (app_settings).
export type BonusKind = "earn" | "use" | "refund" | "reverse" | "expire" | "adjust";

export const bonusTransactions = pgTable(
  "bonus_transactions",
  {
    id: serial("id").primaryKey(),
    /** Neon Auth user id */
    userId: text("user_id").notNull(),
    /** Positive adds to the balance, negative takes from it */
    amountOre: integer("amount_ore").notNull(),
    /**
     * earn: from an order when shipped. use: paid part of an order. refund: use given back when
     * the order was cancelled. reverse: earn taken back when it was cancelled. expire: unused
     * bonus after the expiry. adjust: by hand in the admin.
     */
    kind: text("kind").$type<BonusKind>().notNull(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    /** Admin who made an adjustment */
    createdBy: text("created_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bonus_transactions_user_idx").on(t.userId),
    // One of each per order, so retries (webhook and confirmation page) cannot count twice
    uniqueIndex("bonus_transactions_order_kind_idx").on(t.orderId, t.kind),
  ]
);
