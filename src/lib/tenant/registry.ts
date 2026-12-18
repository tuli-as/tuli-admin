import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { connect } from "@/db/connect";
import * as platformSchema from "@/db/platform-schema";
import { memo } from "./memo";
import { testHostTenant, tuliSubdomain } from "./hosts";

// Which business a request belongs to, from the business register (PLATFORM_DATABASE_URL).
// Looked up by hostname in src/proxy.ts on every request, so results are kept in memory per
// server instance (src/lib/tenant/memo.ts): a new domain or a changed setting shows within about
// a minute, and if the register does not answer, the last known business is used instead of 404.

export type Tenant = typeof platformSchema.tenants.$inferSelect;

let _db: ReturnType<typeof connect<typeof platformSchema>> | null = null;

export function hasRegistry(): boolean {
  return Boolean(process.env.PLATFORM_DATABASE_URL);
}

export function platformDb() {
  const url = process.env.PLATFORM_DATABASE_URL;
  if (!url) throw new Error("PLATFORM_DATABASE_URL is not set");
  if (!_db) _db = connect(url, platformSchema);
  return _db;
}

/** "WWW.Lindehud.no:443." → "www.lindehud.no" */
export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

/**
 * Hosts that are not a business's own domain, but should still show one: plain localhost in
 * development (DEV_TENANT; 404 without it), <slug>.localhost in development, and Vercel's test addresses. `<id>-plattform-test.vercel.app`
 * (an alias set with `vercel alias set`) gives that business; other *.vercel.app addresses give
 * PREVIEW_TENANT.
 */
function fallbackTenantId(host: string): string | null {
  if (process.env.NODE_ENV === "development" && (host === "localhost" || host === "127.0.0.1")) {
    return process.env.DEV_TENANT || null;
  }
  // <slug>.localhost in development: a business that signed up on app.localhost (src/lib/signup/rules.ts)
  const local = process.env.NODE_ENV === "development" ? /^([a-z0-9-]+)\.localhost$/.exec(host) : null;
  if (local && local[1] !== "app") return local[1];
  // <slug>.tuli.no: every business has one from the start (src/lib/tenant/hosts.ts)
  const sub = tuliSubdomain(host);
  if (sub) return sub;
  const testId = testHostTenant(host);
  if (testId) return testId;
  if (host.endsWith(".vercel.app")) return process.env.PREVIEW_TENANT || null;
  return null;
}

/**
 * Production serves active businesses only. Preview deploys (behind Vercel's login) and development
 * also serve paused ones, so a business can be tested on its test address before it moves in.
 */
const visibleStatuses = (): Tenant["status"][] =>
  process.env.VERCEL_ENV === "production" ? ["active"] : ["active", "paused"];

const TIMES = { freshMs: 60_000, staleMs: 60 * 60_000 };
const hostIds = memo<string | null>("host", TIMES);
const tenants = memo<Tenant | null>("business", TIMES);

/** The business straight from the register, without this instance's memory */
export async function loadTenantById(id: string): Promise<Tenant | null> {
  const t = platformSchema.tenants;
  const [row] = await platformDb()
    .select()
    .from(t)
    .where(and(eq(t.id, id), inArray(t.status, visibleStatuses())));
  return row ?? null;
}

const rechecked = new Map<string, number>();

/**
 * The business fresh from the register, when this instance may be behind: a function that was just
 * switched on is known at once on the instance that saved it, and within a minute on the others. The
 * proxy asks before it closes an address the business has not switched on, so a new function opens
 * straight away. At most one look every five seconds per business, so addresses that really are off
 * do not send every request to the register.
 */
export async function recheckTenant(id: string): Promise<Tenant | null> {
  if (!hasRegistry()) return null;
  const now = Date.now();
  if (now - (rechecked.get(id) ?? 0) < 5_000) return null;
  rechecked.set(id, now);
  const row = await loadTenantById(id);
  if (row) tenants.set(id, row);
  return row;
}

export async function getTenantById(id: string): Promise<Tenant | null> {
  if (!hasRegistry()) return null;
  return tenants.get(id, () => loadTenantById(id));
}

/** All active businesses, for jobs that run for each of them (cron) */
export async function listActiveTenants(): Promise<Tenant[]> {
  if (!hasRegistry()) return [];
  const t = platformSchema.tenants;
  return platformDb().select().from(t).where(eq(t.status, "active")).orderBy(t.id);
}

/** The active business that owns this hostname, or null (the proxy then answers 404) */
export async function findTenantByHost(rawHost: string): Promise<Tenant | null> {
  const host = normalizeHost(rawHost);
  const fallback = fallbackTenantId(host);

  if (!hasRegistry()) return null;

  // One query for both the host and the business, so a new instance answers after one round trip
  const id = await hostIds.get(host, async () => {
    const t = platformSchema.tenants;
    const [row] = await platformDb()
      .select()
      .from(t)
      .where(and(sql`${host} = any(${t.domains})`, eq(t.status, "active")));
    if (row) tenants.set(row.id, row);
    return row?.id ?? fallback;
  });
  return id ? getTenantById(id) : null;
}

/** Forgets a deleted business in this instance at once, with the hosts that pointed to it */
export function forgetTenant(id: string, hosts: string[]): void {
  tenants.delete(id);
  for (const h of hosts) hostIds.delete(normalizeHost(h));
}

/** The business whose Stripe account (Stripe Connect) this is, for the Connect webhook */
export async function findTenantByStripeAccount(accountId: string): Promise<Tenant | null> {
  if (!hasRegistry() || !accountId) return null;
  const t = platformSchema.tenants;
  const [row] = await platformDb()
    .select()
    .from(t)
    .where(and(sql`${t.settings} -> 'stripeConnect' ->> 'accountId' = ${accountId}`, eq(t.status, "active")));
  return row ?? null;
}

/**
 * Merges these settings into a business's settings in the register (top-level keys are replaced),
 * and forgets the cached copy on this instance. Other instances see it within a minute.
 */
export async function updateTenantSettings(id: string, patch: Partial<Tenant["settings"]>): Promise<void> {
  const t = platformSchema.tenants;
  await platformDb()
    .update(t)
    .set({ settings: sql`${t.settings} || ${JSON.stringify(patch)}::jsonb`, updatedAt: sql`now()` })
    .where(eq(t.id, id));
  tenants.delete(id);
}

/**
 * Sets and removes a business's own texts (settings.copy) in one go, without touching the others, even
 * when two people save at the same time.
 */
export async function updateTenantCopy(id: string, set: Record<string, string>, remove: string[]): Promise<void> {
  const t = platformSchema.tenants;
  await platformDb()
    .update(t)
    .set({
      settings: sql`jsonb_set(${t.settings}, '{copy}', (coalesce(${t.settings}->'copy', '{}'::jsonb) || ${JSON.stringify(set)}::jsonb) - array(select jsonb_array_elements_text(${JSON.stringify(remove)}::jsonb)))`,
      updatedAt: sql`now()`,
    })
    .where(eq(t.id, id));
  tenants.delete(id);
}

/** Changes columns of a business in the register (modules, site_published …) and forgets the cached copy */
export async function updateTenant(id: string, set: Partial<Pick<Tenant, "modules" | "sitePublished" | "plan" | "trialEndsAt" | "name" | "orgNumber">>): Promise<void> {
  const t = platformSchema.tenants;
  await platformDb()
    .update(t)
    .set({ ...set, updatedAt: sql`now()` })
    .where(eq(t.id, id));
  tenants.delete(id);
}
