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
import type { PickupPoint } from "./shared/pickup-point";

// The tables owned by the shop plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Web shop catalog. Prices are stored in øre (1 NOK = 100 øre, incl. VAT) so sale prices
// like 371,25 kr are exact. src/plugins/shop/api/catalog.ts converts them to NOK for the app.

export const brands = pgTable("brands", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  logo: text("logo").notNull().default(""),
});

export const categories = pgTable("categories", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  image: text("image").notNull().default(""),
  /** "Ansikt" or "Kropp"; "" = its own tab in the shop (like Makeup) */
  parentCategory: text("parent_category").notNull().default(""),
  position: integer("position").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    shortDescription: text("short_description").notNull().default(""),
    priceOre: integer("price_ore").notNull(),
    compareAtPriceOre: integer("compare_at_price_ore"),
    images: text("images").array().notNull().default([]),
    categorySlug: text("category_slug").references(() => categories.slug, { onDelete: "set null" }),
    brandSlug: text("brand_slug").references(() => brands.slug, { onDelete: "set null" }),
    ingredients: text("ingredients").notNull().default(""),
    howToUse: text("how_to_use").notNull().default(""),
    inStock: boolean("in_stock").notNull().default(true),
    /** Units in stock. null = stock is not tracked for this product. */
    stock: integer("stock"),
    /** The weight in the parcel, packed, in grams, and its size in cm; null = not entered (Ryan 2026-11-29) */
    weightGrams: integer("weight_grams"),
    lengthCm: integer("length_cm"),
    widthCm: integer("width_cm"),
    heightCm: integer("height_cm"),
    /** MVA in percent: 25 for skin care and most goods, 15 for food such as dietary supplements */
    vatRate: integer("vat_rate").notNull().default(25),
    featured: boolean("featured").notNull().default(false),
    /** Hidden products are kept but not shown in the shop */
    published: boolean("published").notNull().default(true),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    // A shop's own fields from before the standard template.
    /** Short line, e.g. "Mild og allsidig." */
    tagline: text("tagline").notNull().default(""),
    /** The handwritten badge on the photo, one entry per line, e.g. ["Mild", "allsidig"] */
    badge: text("badge").array().notNull().default([]),
    taste: text("taste").notNull().default(""),
    pairing: text("pairing").notNull().default(""),
    /**
     * What the product is like, as short pairs shown by its name (Ryan 2026-11-26, for every business):
     * «Smak: Mild og allsidig», «Passer til: Yoghurt». Taste and pairing from before were moved here.
     */
    facts: jsonb("facts").$type<{ label: string; value: string }[]>().notNull().default([]),
    /** Label colour: background behind the photo and the text colour in the badge */
    color: text("color").notNull().default("#F7F1E3"),
    /** Dark colour of the label: badge background and buttons */
    inkColor: text("ink_color").notNull().default("#1F1410"),
    /** Shown in the scrolling "Sortene" section on the front page */
    showInSorts: boolean("show_in_sorts").notNull().default(false),
    /** Manual order (lowest first) where a business sorts its products by hand */
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_category_idx").on(t.categorySlug), index("products_brand_idx").on(t.brandSlug)]
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** null = no price yet: shown as "På forespørsel" and cannot be put in the cart */
    priceOre: integer("price_ore"),
    compareAtPriceOre: integer("compare_at_price_ore"),
    inStock: boolean("in_stock").notNull().default(true),
    stock: integer("stock"),
    /** Its own weight in grams, when it differs from the product's (a 1 kg jar, not 250 g) */
    weightGrams: integer("weight_grams"),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("variants_product_idx").on(t.productId)]
);

// Orders. An order is created as "pending" when the customer goes to payment, and becomes
// "paid" when Stripe confirms it (webhook or the confirmation page, whichever comes first).
// Prices are copied onto the order, so later price changes do not affect old orders.

export const ORDER_STATUSES = ["pending", "paid", "shipped", "cancelled"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** "post" = sent with Posten/Bring, "pickup" = collected at the clinic */
export type ShippingMethod = "post" | "pickup";

export type PaymentProvider = "stripe" | "vipps";

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    /** Unguessable id for the confirmation page link */
    publicId: uuid("public_id").notNull().unique().defaultRandom(),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    /** Neon Auth user id when the customer was logged in */
    customerId: text("customer_id"),
    email: text("email").notNull().default(""),
    name: text("name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    addressLine1: text("address_line1").notNull().default(""),
    addressLine2: text("address_line2").notNull().default(""),
    postalCode: text("postal_code").notNull().default(""),
    city: text("city").notNull().default(""),
    country: text("country").notNull().default("NO"),
    shippingMethod: text("shipping_method").$type<ShippingMethod>().notNull().default("post"),
    /** Pickup point the customer chose in the cart; null = the carrier picks the nearest */
    pickupPoint: jsonb("pickup_point").$type<PickupPoint>(),
    subtotalOre: integer("subtotal_ore").notNull(),
    shippingOre: integer("shipping_ore").notNull(),
    /** Discount from a promotion code entered on the Stripe payment page */
    discountOre: integer("discount_ore").notNull().default(0),
    discountCode: text("discount_code").notNull().default(""),
    /** The part of discountOre paid with the customer's bonus (a discount too, so it lowers the MVA base) */
    bonusOre: integer("bonus_ore").notNull().default(0),
    /** Bonus the order gives the customer, credited when it is shipped */
    bonusEarnOre: integer("bonus_earn_ore").notNull().default(0),
    /** Gift card used in the shop: code and the amount taken from it */
    giftCardCode: text("gift_card_code").notNull().default(""),
    giftCardOre: integer("gift_card_ore").notNull().default(0),
    totalOre: integer("total_ore").notNull(),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    /** Stripe's fee for the payment (øre), fetched for the MVA report; null = not fetched yet */
    stripeFeeOre: integer("stripe_fee_ore"),
    /** "stripe" (card, Klarna, Apple/Google Pay …) or "vipps" */
    paymentProvider: text("payment_provider").$type<PaymentProvider>().notNull().default("stripe"),
    /** Vipps ePayment reference; empty for Stripe orders */
    vippsReference: text("vipps_reference").notNull().default(""),
    /** When a Vipps payment was captured (taken). Vipps reserves at purchase; we capture when shipped */
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    trackingNumber: text("tracking_number").notNull().default(""),
    /** Shipment at the shipping provider (Profrakt); empty until a label is made */
    shipmentId: text("shipment_id").notNull().default(""),
    /** Shipping label (PDF) and the carrier's tracking page */
    labelUrl: text("label_url").notNull().default(""),
    trackingUrl: text("tracking_url").notNull().default(""),
    /** Internal note from the clinic */
    note: text("note").notNull().default(""),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    /** When a paid order was cancelled (and refunded): a credit in that MVA period */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("orders_status_idx").on(t.status),
    index("orders_paid_at_idx").on(t.paidAt),
    index("orders_vipps_reference_idx").on(t.vippsReference),
    index("orders_customer_idx").on(t.customerId),
    index("orders_email_idx").on(t.email),
  ]
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    variantName: text("variant_name").notNull().default(""),
    image: text("image").notNull().default(""),
    unitPriceOre: integer("unit_price_ore").notNull(),
    quantity: integer("quantity").notNull(),
    /** MVA rate when sold, so later changes to the product do not change old orders */
    vatRate: integer("vat_rate").notNull().default(25),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)]
);

// Anonymous product statistics: how often each product page is seen and how often a product is
// put in the cart, counted per day. No cookies, no IP address and nothing that tells visitors
// apart, so it needs no consent and covers every visitor (unlike Google Analytics). Purchases
// come from the orders. Shown in Admin → Statistikk.
export const productStats = pgTable(
  "product_stats",
  {
    /** Day in Norway */
    day: date("day").notNull(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    views: integer("views").notNull().default(0),
    addsToCart: integer("adds_to_cart").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.productId] })]
);
