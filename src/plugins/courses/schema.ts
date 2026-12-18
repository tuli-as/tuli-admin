import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  uuid,
} from "drizzle-orm/pg-core";

// The tables owned by the courses plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// ---- Kurs og arrangementer (docs/kurs.md, Ryan 2026-11-28) ----
// A course is one evening (enkelt), a series bought as a whole (rekke), or a weekly class booked one
// session at a time (fast). Seats are counted on the course (rekke) or on the session (enkelt, fast), and
// taken with one conditional update (seats_taken < capacity), so two people can never get the last seat.

export const COURSE_KINDS = ["enkelt", "rekke", "fast"] as const;

export type CourseKind = (typeof COURSE_KINDS)[number];

export const courses = pgTable(
  "courses",
  {
    id: serial("id").primaryKey(),
    publicId: uuid("public_id").notNull().unique().defaultRandom(),
    slug: text("slug").notNull().unique(),
    kind: text("kind").$type<CourseKind>().notNull().default("enkelt"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    image: text("image").notNull().default(""),
    location: text("location").notNull().default(""),
    /** For the whole course (enkelt, rekke) or per session (fast) */
    priceOre: integer("price_ore").notNull().default(0),
    vatRate: integer("vat_rate").notNull().default(25),
    /** Seats per session (enkelt, fast) or on the course (rekke) */
    capacity: integer("capacity").notNull(),
    /** Seats taken on a series (rekke); the sessions count their own for the others */
    seatsTaken: integer("seats_taken").notNull().default(0),
    /** Participants may cancel themselves, with the money back, until this many hours before it starts */
    cancelHours: integer("cancel_hours").notNull().default(48),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const courseSessions = pgTable(
  "course_sessions",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    seatsTaken: integer("seats_taken").notNull().default(0),
    /** Cancelled by the business: everyone on it got the money back */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("course_sessions_course_idx").on(t.courseId, t.startsAt)]
);

export const COURSE_SIGNUP_STATUSES = ["held", "confirmed", "waitlist", "offered", "cancelled", "refunded"] as const;

export type CourseSignupStatus = (typeof COURSE_SIGNUP_STATUSES)[number];

export const courseSignups = pgTable(
  "course_signups",
  {
    id: serial("id").primaryKey(),
    publicId: uuid("public_id").notNull().unique().defaultRandom(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    /** The session for enkelt and fast; empty for a series (rekke), which is the whole course */
    sessionId: integer("session_id").references(() => courseSessions.id, { onDelete: "cascade" }),
    /** held: a seat kept while paying; waitlist: no seat; offered: a seat kept for someone from the waitlist */
    status: text("status").$type<CourseSignupStatus>().notNull().default("held"),
    customerUserId: text("customer_user_id").notNull().default(""),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull().default(""),
    customerPhone: text("customer_phone").notNull().default(""),
    /** Copied when signing up, so it reads the same if the course changes */
    courseTitle: text("course_title").notNull(),
    priceOre: integer("price_ore").notNull(),
    vatRate: integer("vat_rate").notNull().default(25),
    paidOre: integer("paid_ore").notNull().default(0),
    refundedOre: integer("refunded_ore").notNull().default(0),
    giftCardCode: text("gift_card_code").notNull().default(""),
    giftCardOre: integer("gift_card_ore").notNull().default(0),
    paymentProvider: text("payment_provider").notNull().default(""),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    vippsReference: text("vipps_reference").unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    offerExpiresAt: timestamp("offer_expires_at", { withTimezone: true }),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** "kunde", an admin e-mail, or "system" (hold or offer ran out) */
    cancelledBy: text("cancelled_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("course_signups_course_idx").on(t.courseId, t.sessionId, t.status),
    index("course_signups_customer_idx").on(t.customerUserId),
  ]
);
