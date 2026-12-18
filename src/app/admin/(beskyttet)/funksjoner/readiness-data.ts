import "server-only";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isLive } from "@/lib/live/rules";
import type { getTenant } from "@/lib/tenant/context";
import type { Readiness } from "./readiness";

// The numbers behind «Før kundene kan bruke den» (readiness.ts), for Oversikt and the overview pages

/** What is in place for each function, from the business's own data (readiness.ts makes the lists of it) */
export async function readiness(tenant: Awaited<ReturnType<typeof getTenant>>, payment: boolean): Promise<Readiness> {
  const db = getDb();
  const n = async (q: Promise<{ n: number }[]>) => (await q.catch(() => [{ n: 0 }]))[0]?.n ?? 0;
  const [products, noWeight, oldPages, articles, campaigns, codes, staff, services, treatments, courses, subscribers, members] = await Promise.all([
    n(db.select({ n: count() }).from(schema.products)),
    n(db.select({ n: count() }).from(schema.products).where(and(eq(schema.products.published, true), isNull(schema.products.weightGrams)))),
    n(db.select({ n: count() }).from(schema.pages).where(eq(schema.pages.published, true))),
    n(db.select({ n: count() }).from(schema.articles).where(eq(schema.articles.published, true))),
    n(db.select({ n: count() }).from(schema.campaigns)),
    n(db.select({ n: count() }).from(schema.discountCodes)),
    n(db.select({ n: count() }).from(schema.staff).where(eq(schema.staff.active, true))),
    n(db.select({ n: count() }).from(schema.bookingServices)),
    n(db.select({ n: count() }).from(schema.treatments)),
    n(db.select({ n: count() }).from(schema.courses).where(eq(schema.courses.published, true))),
    n(db.select({ n: count() }).from(schema.newsletterSubscribers)),
    n(db.select({ n: count() }).from(schema.clubMembers).where(isNull(schema.clubMembers.leftAt))),
  ]);
  return {
    payment,
    live: isLive(tenant),
    published: tenant.sitePublished,
    shipping: Boolean(tenant.settings.shipping?.setAt),
    products,
    noWeight,
    pages: (tenant.settings.content?.pages?.length ?? 0) + oldPages,
    articles,
    campaigns,
    codes,
    staff,
    services,
    treatments,
    courses,
    recipients: subscribers + members,
  };
}
