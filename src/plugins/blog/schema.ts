import {
  boolean,
  pgTable,
  serial,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

// The tables owned by the blog plugin (docs/plugins.md, fase 5). The tables keep their names and
// their migrations in ./drizzle; only the place in the code is new. Re-exported from src/db/schema.ts,
// which drizzle-kit reads, so code may import them from "@/db/schema" as before.

// Blog articles (/blogg), written in Admin → Blogg. The body is HTML from the editor,
// cleaned on save (src/lib/article-html.ts).

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    /** Short introduction: shown in the list and used as meta description */
    excerpt: text("excerpt").notNull().default(""),
    body: text("body").notNull().default(""),
    image: text("image").notNull().default(""),
    author: text("author").notNull().default(""),
    published: boolean("published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Optional overrides for Google */
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("articles_published_idx").on(t.published, t.publishedAt)]
);
