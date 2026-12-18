import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

// The tables owned by the newsletter plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Newsletters to the customer club, written in Admin → Nyhetsbrev. Sending happens in daily
// batches (Resend's free plan allows 100 e-mails a day, shared with order e-mails): when a
// newsletter is sent, everyone who should get it is listed in newsletter_recipients, and each
// batch sends to the next ones still pending.

export const NEWSLETTER_STATUSES = ["draft", "sending", "sent"] as const;

export type NewsletterStatus = (typeof NEWSLETTER_STATUSES)[number];

export const newsletters = pgTable("newsletters", {
  id: serial("id").primaryKey(),
  subject: text("subject").notNull().default(""),
  /** The grey text after the subject in the inbox */
  preheader: text("preheader").notNull().default(""),
  image: text("image").notNull().default(""),
  body: text("body").notNull().default(""),
  /** Optional button at the end */
  buttonLabel: text("button_label").notNull().default(""),
  buttonUrl: text("button_url").notNull().default(""),
  status: text("status").$type<NewsletterStatus>().notNull().default("draft"),
  createdBy: text("created_by").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const newsletterRecipients = pgTable(
  "newsletter_recipients",
  {
    newsletterId: integer("newsletter_id")
      .notNull()
      .references(() => newsletters.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    /** "pending", "sent", "failed" or "skipped" (unsubscribed before it was their turn) */
    status: text("status").notNull().default("pending"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.newsletterId, t.email] }), index("newsletter_recipients_status_idx").on(t.status)]
);

// Newsletter sign-ups for businesses without a customer club (the form on the front page). Someone who unsubscribes keeps their row with unsubscribedAt set, as a record of when they
// said yes and no. Shown in Admin → Kunder.
export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: serial("id").primaryKey(),
  /** Always lower case */
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  /** Where they signed up, e.g. "forsiden" */
  source: text("source").notNull().default(""),
  subscribedAt: timestamp("subscribed_at", { withTimezone: true }).notNull().defaultNow(),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
});
