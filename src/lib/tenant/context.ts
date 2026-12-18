import "server-only";
import { moduleOn } from "./modules";
import { cache } from "react";
import { draftMode, headers } from "next/headers";
import { after } from "next/server";
import { HIDDEN_HEADER, TENANT_HEADER } from "./constants";
import { unstable_cache } from "next/cache";
import { getTenantById, hasRegistry, loadTenantById, type Tenant } from "./registry";
import { getSecret } from "./secrets";
import { runWithTenant, scopedTenantId } from "./scope";
import type { TenantModules, TenantSettings } from "./types";

// The business the current request belongs to. src/proxy.ts sets TENANT_HEADER from the
// hostname on every request (and overwrites any value the browser sent), so server code never
// works out the business itself. Throws when there is none: better an error than another
// business's data.
//
// Where the business comes from, in this order:
// 1. runWithTenant(id, …): code outside a request or inside a cache (tenantCache, cron jobs,
//    webhooks looping over businesses, scripts, generateStaticParams).
// 2. The address: public pages live in src/app/sites/[tenant], and next/root-params gives
//    [tenant] without reading the request, so pages built ahead of time stay static.
// 3. TENANT_HEADER: server actions, route handlers and the admin, where root params are not
//    available. Reading it makes a page dynamic, which those are anyway.

export { runWithTenant };

async function fromAddress(): Promise<string | undefined> {
  try {
    // Loaded here, not at the top: outside Next (scripts) the module is only a placeholder that
    // throws, and scripts always run inside runWithTenant, so they never get this far
    const { tenant: tenantParam } = await import("next/root-params");
    return await tenantParam();
  } catch {
    // Server actions and route handlers: not allowed there, the header is used instead
    return undefined;
  }
}

/** The id of the current business, and where it came from */
async function tenantSource(): Promise<{ id: string; from: "scope" | "address" | "header" }> {
  const scoped = scopedTenantId();
  if (scoped) return { id: scoped, from: "scope" };
  const fromPath = await fromAddress();
  if (fromPath) return { id: fromPath, from: "address" };
  const id = (await headers()).get(TENANT_HEADER);
  if (!id) throw new Error("No business for this request (missing x-tenant)");
  return { id, from: "header" };
}

/** The id of the current business */
export async function getTenantId(): Promise<string> {
  return (await tenantSource()).id;
}

/** The tag of a business's register row in Next's data cache; updateTag it after a change in the admin */
export const tenantRowTag = (id: string) => `tenant-row:${id}`;

const DATES = ["createdAt", "updatedAt", "trialEndsAt"] as const;

/**
 * In Next, the business comes from Next's data cache, which all server instances share, so a change
 * made in the admin (updateTag(tenantRowTag(id))) shows on the next render everywhere. The memory of
 * each instance (getTenantById) would show the old settings for up to a minute, and a page rebuilt
 * in that minute would keep them for five more. Scripts have no data cache and use the register.
 */
async function lookupTenant(id: string): Promise<Tenant | null> {
  if (!process.env.NEXT_RUNTIME || !hasRegistry()) return getTenantById(id);
  const row = await unstable_cache(() => loadTenantById(id), ["tenant-row", id], { tags: [tenantRowTag(id)], revalidate: 60 })();
  if (!row) return null;
  // The data cache keeps JSON, so the dates come back as strings
  const revived = { ...row } as Record<string, unknown>;
  for (const k of DATES) if (typeof revived[k] === "string") revived[k] = new Date(revived[k] as string);
  return revived as Tenant;
}

const tenantFor = cache(async (id: string): Promise<Tenant> => {
  // Almost every page needs the business's keys next (its database), so on a new instance both
  // are fetched from the register at the same time instead of one after the other
  if (hasRegistry()) getSecret(id, "DATABASE_URL").catch(() => {});
  const tenant = await lookupTenant(id);
  if (!tenant) throw new Error(`Unknown business: ${id}`);
  return tenant;
});

export async function getTenant(): Promise<Tenant> {
  const { id, from } = await tenantSource();
  const tenant = await tenantFor(id);
  const hidden = from === "address" ? await hiddenOnPage(tenant) : from === "header" ? await hiddenHere() : null;
  return hidden ? withoutHidden(tenant, hidden) : tenant;
}

/** The owner's preview (draft mode), where nothing is hidden. Reading it keeps a page static. */
async function previewing(): Promise<boolean> {
  try {
    return (await draftMode()).isEnabled;
  } catch {
    return false;
  }
}

/**
 * The functions hidden from the visitors on a public page (src/app/sites/[tenant]), from the business's
 * own settings. Never from the request: these pages are built ahead of time and on first visit, and
 * reading headers() there made every address that was not built answer 500 («Page changed from static
 * to dynamic at runtime», two customers' sites 2026-11-29), also inside a try/catch.
 */
async function hiddenOnPage(tenant: Tenant): Promise<string | null> {
  const hidden = (tenant.settings.hiddenOnSite ?? []).filter((m) => tenant.modules[m as keyof TenantModules]);
  if (!hidden.length || (await previewing())) return null;
  return hidden.join(",");
}

/**
 * The same for server actions and route handlers called from a public page, where the address is not
 * known: the proxy has said what is hidden (HIDDEN_HEADER). These are dynamic anyway.
 */
const hiddenHere = cache(async (): Promise<string | null> => {
  try {
    const hidden = (await headers()).get(HIDDEN_HEADER);
    if (!hidden) return null;
    return (await previewing()) ? null : hidden;
  } catch {
    // Outside a request (scripts, jobs): nothing is hidden
    return null;
  }
});

/** The business as its visitors see it: the hidden functions are off */
const withoutHidden = cache((tenant: Tenant, hidden: string): Tenant => {
  const modules = { ...tenant.modules };
  for (const m of hidden.split(",")) delete modules[m as keyof TenantModules];
  return { ...tenant, modules };
});

/** The business's contact details and shop settings */
export async function getSite(): Promise<TenantSettings> {
  return (await getTenant()).settings;
}

export async function hasModule(module: keyof TenantModules): Promise<boolean> {
  return moduleOn((await getTenant()).modules, module);
}

/**
 * One of the current business's keys or settings from the register (STRIPE_SECRET_KEY,
 * VIPPS_TEST …), or null when it has none. Without a register it reads
 * process.env; with the register it never does, so a business without a key never gets another's.
 */
export async function tenantSecret(key: string): Promise<string | null> {
  if (!hasRegistry()) return process.env[key]?.trim() || null;
  const value = await getSecret(await getTenantId(), key);
  return value?.trim() || null;
}

/**
 * after() for the current business: the job runs after the response, where the request may no
 * longer say which business it was, so the business is captured now and given to the job.
 */
export async function afterForTenant(job: () => unknown): Promise<void> {
  const id = await getTenantId();
  after(() => runWithTenant(id, job));
}

/** Several keys at once; true when all of them are set */
export async function hasTenantSecrets(...keys: string[]): Promise<boolean> {
  const values = await Promise.all(keys.map(tenantSecret));
  return values.every(Boolean);
}
