import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { tenantCache } from "@/lib/tenant/cache";
import { ownTextFor, type OwnTextSlug } from "../shared/own-texts";

// Pages the clinic writes in Admin → Sider, shown at lindehud.no/<slug>.

export const PAGES_TAG = "pages";

export type PageRow = typeof schema.pages.$inferSelect;

/**
 * Addresses taken by the site itself: a page with one of these would never be shown, since
 * Next.js serves its own routes first.
 */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "behandlinger", "bekreftelse", "blogg", "blogs", "artikler", "frakt-og-retur", "gavekort", "handlekurv",
  "kampanjer", "kasse", "kategorier", "kontakt", "konto", "kundeklubb", "merker", "nyhetsbrev", "om-oss", "personvern",
  "produkter", "salgsbetingelser", "sitemap.xml", "robots.txt", "collections", "products", "pages", "cart", "account",
]);

const loadPublished = tenantCache(
  async (): Promise<PageRow[]> =>
    getDb().select().from(schema.pages).where(eq(schema.pages.published, true)).orderBy(asc(schema.pages.position), asc(schema.pages.id)),
  ["published-pages"],
  // Changed only in the admin, which clears the cache straight away
  { revalidate: 86400, tags: [PAGES_TAG] }
);

/** Not the business's own terms and privacy policy: they are in the footer and the sitemap already, at the platform's addresses */
export async function listPublishedPages(): Promise<PageRow[]> {
  if (!hasDatabase()) return [];
  try {
    return (await loadPublished()).filter((p) => !ownTextFor(p.slug));
  } catch (error) {
    console.error("[pages] could not load", String(error));
    return [];
  }
}

export async function getPublishedPage(slug: string): Promise<PageRow | null> {
  return (await listPublishedPages()).find((p) => p.slug === slug) ?? null;
}

/**
 * The business's own terms or privacy policy, or null: then the platform's text is shown. Also with Egne sider off, so
 * the terms never change because a function was switched off. When the database does not answer this throws, and the
 * page from before stays up: the wrong terms are worse than old ones.
 */
export async function getOwnText(slug: OwnTextSlug): Promise<PageRow | null> {
  if (!hasDatabase()) return null;
  try {
    return (await loadPublished()).find((p) => p.slug === slug) ?? null;
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    // A business without the table has no pages of its own
    if (e?.code === "42P01" || e?.cause?.code === "42P01") return null;
    throw error;
  }
}

/** For the footer: title and address of the pages linked there */
export async function listFooterPages(): Promise<{ slug: string; title: string }[]> {
  return (await listPublishedPages()).filter((p) => p.inFooter).map((p) => ({ slug: p.slug, title: p.title }));
}

export async function listPagesForAdmin(): Promise<PageRow[]> {
  return getDb().select().from(schema.pages).orderBy(asc(schema.pages.position), asc(schema.pages.id));
}

export async function getPageForAdmin(id: number): Promise<PageRow | null> {
  const [row] = await getDb().select().from(schema.pages).where(eq(schema.pages.id, id));
  return row ?? null;
}
