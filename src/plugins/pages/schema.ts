import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// The tables owned by the pages plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Simple pages the clinic writes itself in Admin → Sider (e.g. "Ønsker du å jobbe med oss?"),
// shown at lindehud.no/<slug>. The body is HTML from the same editor as the blog.
export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  /** Short introduction under the title; also the description in Google */
  intro: text("intro").notNull().default(""),
  image: text("image").notNull().default(""),
  body: text("body").notNull().default(""),
  /** Pictures shown under the text, e.g. of the rooms */
  gallery: text("gallery").array().notNull().default([]),
  published: boolean("published").notNull().default(false),
  /** Linked from the footer (under Snarveier) */
  inFooter: boolean("in_footer").notNull().default(true),
  /** A box at the end with the clinic's e-mail and phone */
  showContact: boolean("show_contact").notNull().default(true),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
