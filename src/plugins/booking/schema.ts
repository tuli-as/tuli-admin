import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  uuid,
  primaryKey,
  date,
} from "drizzle-orm/pg-core";
import { treatments } from "../treatments/schema";
import { staff } from "../../db/core-schema";

// The tables owned by the booking plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Booking (module booking, src/lib/booking). Customers book a service (a priced variant of a
// treatment with an exact duration) with a member of staff. Times are stored in UTC; opening
// hours are minutes after midnight in Europe/Oslo. Migration 0030 adds what Drizzle cannot express:
// exclusion constraints so the same member of staff or the same room or machine can never be booked
// twice at once, and a trigger that frees a booking's rooms and machines when it is cancelled.

/** Working hours on one Oslo date, for staff with schedule «vakter». Several rows on a day leave gaps. */
export const staffShifts = pgTable(
  "staff_shifts",
  {
    id: serial("id").primaryKey(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    /** Minutes after midnight, Oslo time */
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    createdBy: text("created_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("staff_shifts_staff_day_idx").on(t.staffId, t.day)]
);

/** Weekly working hours. Several rows on the same day leave gaps (lunch). */
export const staffHours = pgTable(
  "staff_hours",
  {
    id: serial("id").primaryKey(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    /** 1 = Monday … 7 = Sunday */
    weekday: integer("weekday").notNull(),
    /** Minutes after midnight, Oslo time: 540 = 09:00 */
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
  },
  (t) => [index("staff_hours_staff_idx").on(t.staffId)]
);

/** Holidays and other absence: no bookings between startsAt and endsAt */
export const staffAbsences = pgTable(
  "staff_absences",
  {
    id: serial("id").primaryKey(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** "ferie", "fravær" or free text; only shown in the admin */
    reason: text("reason").notNull().default(""),
    createdBy: text("created_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("staff_absences_staff_idx").on(t.staffId, t.startsAt)]
);

/** Days the whole clinic is closed (public holidays, Christmas), as Oslo dates */
export const closedDays = pgTable("closed_days", {
  day: date("day", { mode: "string" }).primaryKey(),
  reason: text("reason").notNull().default(""),
});

/** Rooms and machines. Two lasers of the same model are two resources with the same kind. */
export const resources = pgTable("resources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** What services ask for, e.g. "Behandlingsrom" or "Laser" */
  kind: text("kind").notNull(),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
});

export const ONLINE_PAYMENT = ["optional", "required", "none"] as const;

export type OnlinePayment = (typeof ONLINE_PAYMENT)[number];

/** What a customer books: "Laser hårfjerning – Overleppe", 15 min, 990 kr */
export const bookingServices = pgTable(
  "booking_services",
  {
    id: serial("id").primaryKey(),
    treatmentId: integer("treatment_id")
      .notNull()
      .references(() => treatments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    durationMin: integer("duration_min").notNull(),
    /** Cleaning or preparation after the treatment, not bookable */
    bufferMin: integer("buffer_min").notNull().default(0),
    priceOre: integer("price_ore").notNull(),
    /** optional: the customer chooses; required: pay when booking; none: pay in the clinic */
    onlinePayment: text("online_payment").$type<OnlinePayment>().notNull().default("optional"),
    /** MVA when sold in the cash register: 25, 15, or 0 for treatments exempt from MVA */
    vatRate: integer("vat_rate").notNull().default(25),
    published: boolean("published").notNull().default(false),
    position: integer("position").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("booking_services_treatment_idx").on(t.treatmentId)]
);

/** A service needs one free resource of each listed kind (a room, a laser) */
export const serviceRequirements = pgTable(
  "service_requirements",
  {
    serviceId: integer("service_id")
      .notNull()
      .references(() => bookingServices.id, { onDelete: "cascade" }),
    resourceKind: text("resource_kind").notNull(),
  },
  (t) => [primaryKey({ columns: [t.serviceId, t.resourceKind] })]
);

/** Which services each member of staff performs */
export const staffServices = pgTable(
  "staff_services",
  {
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    serviceId: integer("service_id")
      .notNull()
      .references(() => bookingServices.id, { onDelete: "cascade" }),
    /** This person's own length of the service in minutes; null = the service's (a clinic, 2026-11-30: «hvor lang tid vi bruker varierer også fra person til person») */
    durationMin: integer("duration_min"),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.serviceId] })]
);

/**
 * held: waiting for online payment until holdExpiresAt; confirmed: booked; cancelled; no_show; completed.
 * Everything but cancelled keeps the time taken (the exclusion constraints in migration 0030).
 */
export const BOOKING_STATUSES = ["held", "confirmed", "cancelled", "no_show", "completed"] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    /** For links in e-mails and the calendar file */
    publicId: uuid("public_id").notNull().unique().defaultRandom(),
    serviceId: integer("service_id").references(() => bookingServices.id, { onDelete: "set null" }),
    /** Copied when booked, so the booking reads the same if the service changes */
    serviceName: text("service_name").notNull(),
    staffId: integer("staff_id")
      .notNull()
      .references(() => staff.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** endsAt plus the service's buffer: the time the staff member and resources are taken */
    blockedUntil: timestamp("blocked_until", { withTimezone: true }).notNull(),
    status: text("status").$type<BookingStatus>().notNull().default("held"),
    /** Neon Auth user id; empty for a booking made in the admin for someone without an account */
    customerUserId: text("customer_user_id").notNull().default(""),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull().default(""),
    customerPhone: text("customer_phone").notNull().default(""),
    /** Short message to the clinic. Not for health information (that goes in the journal). */
    message: text("message").notNull().default(""),
    priceOre: integer("price_ore").notNull(),
    /** clinic: pay at the appointment; online: pay when booking */
    payment: text("payment").$type<"clinic" | "online">().notNull().default("clinic"),
    /** Paid online by card (Stripe); a gift card's part is in giftCardOre */
    paidOre: integer("paid_ore").notNull().default(0),
    refundedOre: integer("refunded_ore").notNull().default(0),
    /** A gift card used for (part of) the price; taken off the card when the booking is paid */
    giftCardCode: text("gift_card_code").notNull().default(""),
    giftCardOre: integer("gift_card_ore").notNull().default(0),
    /** "stripe" or "vipps" for an online payment */
    paymentProvider: text("payment_provider").notNull().default(""),
    stripeSessionId: text("stripe_session_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    vippsReference: text("vipps_reference").unique(),
    /** Vipps is reserved when booked and captured when the time is attended or missed; what has been captured */
    vippsCapturedOre: integer("vipps_captured_ore").notNull().default(0),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    /** Fee for not showing up or cancelling too late, sent as a payment link (Stripe Checkout) */
    feeOre: integer("fee_ore").notNull().default(0),
    feeSessionId: text("fee_session_id"),
    feePaidAt: timestamp("fee_paid_at", { withTimezone: true }),
    /** "nett", "admin" or "import" */
    source: text("source").notNull().default("nett"),
    /** Admin e-mail for bookings made in the admin; empty when the customer booked */
    createdBy: text("created_by").notNull().default(""),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** "kunde", an admin e-mail, or "system" (hold expired) */
    cancelledBy: text("cancelled_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bookings_starts_idx").on(t.startsAt),
    index("bookings_customer_idx").on(t.customerUserId),
    index("bookings_staff_idx").on(t.staffId, t.startsAt),
  ]
);

/** The rooms and machines a booking uses. Times are copied from the booking (kept in step by a trigger). */
export const bookingResources = pgTable(
  "booking_resources",
  {
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    resourceId: integer("resource_id")
      .notNull()
      .references(() => resources.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    blockedUntil: timestamp("blocked_until", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.resourceId] })]
);
