import "server-only";
import { cache } from "react";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { tenantCache } from "@/lib/tenant/cache";

// Blog articles (/blogg), written in Admin → Blogg. Cached; admin changes clear the cache
// with updateTag(ARTICLES_TAG).

export const ARTICLES_TAG = "articles";

export type ArticleRow = typeof schema.articles.$inferSelect;

/** What the shop pages need. Dates as ISO strings (cached data is stored as JSON). */
export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  image: string;
  author: string;
  publishedAt: string;
  updatedAt: string;
  seoTitle: string;
  seoDescription: string;
}

const fromRow = (r: ArticleRow): Article => ({
  slug: r.slug,
  title: r.title,
  excerpt: r.excerpt,
  body: r.body,
  image: r.image,
  author: r.author,
  publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  seoTitle: r.seoTitle,
  seoDescription: r.seoDescription,
});

const loadPublished = tenantCache(
  async (): Promise<Article[]> => {
    const rows = await getDb()
      .select()
      .from(schema.articles)
      .where(and(eq(schema.articles.published, true), isNotNull(schema.articles.publishedAt)))
      .orderBy(desc(schema.articles.publishedAt));
    return rows.map(fromRow);
  },
  // A new name when the shape changes: what is cached outlives a deploy, under the same name
  ["published-articles-list"],
  // Admin changes clear the cache; the hour is for articles dated ahead, which appear on their date
  { revalidate: 3600, tags: [ARTICLES_TAG] }
);

/** Published articles, newest first. An article dated in the future appears on that date. */
export const listPublishedArticles = cache(async (): Promise<Article[]> => {
  if (!hasDatabase()) return [];
  const articles = await loadPublished();
  const now = new Date().toISOString();
  return articles.filter((a) => a.publishedAt <= now);
});

export async function getPublishedArticle(slug: string): Promise<Article | null> {
  return (await listPublishedArticles()).find((a) => a.slug === slug) ?? null;
}

// Admin

export async function listArticlesForAdmin(): Promise<ArticleRow[]> {
  return getDb().select().from(schema.articles).orderBy(desc(schema.articles.publishedAt), desc(schema.articles.createdAt));
}

export async function getArticleForAdmin(id: number): Promise<ArticleRow | null> {
  const [row] = await getDb().select().from(schema.articles).where(eq(schema.articles.id, id));
  return row ?? null;
}
