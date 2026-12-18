import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { orders } from "../shop/schema";
import { bookings } from "../booking/schema";

// The tables owned by the giftCards plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Gift cards. Bought online (Stripe) or created in the admin (sold in the clinic). The code is
// used at checkout in the shop, or in the clinic where staff register the use in the admin.
// A gift card campaign (Admin → Kampanjer) gives the buyer a separate bonus card (source
// "bonus", bonusForId = the card bought). Bonus cards are not sales: nobody paid for them.

export const GIFT_CARD_STATUSES = ["pending", "active", "cancelled"] as const;

export type GiftCardStatus = (typeof GIFT_CARD_STATUSES)[number];

export const giftCards = pgTable(
  "gift_cards",
  {
    id: serial("id").primaryKey(),
    /** Unguessable id for the gift card page link */
    publicId: uuid("public_id").notNull().unique().defaultRandom(),
    /** What the customer types in, e.g. LINDE-7KQ4-M2XP */
    code: text("code").notNull().unique(),
    status: text("status").$type<GiftCardStatus>().notNull().default("pending"),
    amountOre: integer("amount_ore").notNull(),
    balanceOre: integer("balance_ore").notNull(),
    buyerName: text("buyer_name").notNull().default(""),
    buyerEmail: text("buyer_email").notNull().default(""),
    recipientName: text("recipient_name").notNull().default(""),
    message: text("message").notNull().default(""),
    /** "nett" (bought online), "klinikk" (created in the admin), "shopify" or "bonus" (campaign) */
    source: text("source").notNull().default("nett"),
    /** Bonus card: the gift card it was given for (one bonus card per gift card) */
    bonusForId: integer("bonus_for_id")
      .unique()
      .references((): AnyPgColumn => giftCards.id, { onDelete: "set null" }),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    /** Stripe's fee for the payment (øre), fetched for the MVA report; null = not fetched yet */
    stripeFeeOre: integer("stripe_fee_ore"),
    note: text("note").notNull().default(""),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gift_cards_status_idx").on(t.status)]
);

/** Every time a gift card is used: in the shop (orderId) or in the clinic (registered in the admin) */
export const giftCardUses = pgTable(
  "gift_card_uses",
  {
    id: serial("id").primaryKey(),
    giftCardId: integer("gift_card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "cascade" }),
    amountOre: integer("amount_ore").notNull(),
    /** "nettbutikk" or "klinikk" */
    place: text("place").notNull(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    /** Paid for a booking (module booking) */
    bookingId: integer("booking_id").references((): AnyPgColumn => bookings.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    createdBy: text("created_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gift_card_uses_card_idx").on(t.giftCardId)]
);
