import "server-only";
import { listActiveTenants, type Tenant } from "./registry";
import { runWithTenant } from "./scope";

// Cron jobs run once for the whole platform (vercel.json), not on a business's domain, so they
// go through the businesses one at a time, each inside runWithTenant: its own database, keys and
// settings. One business failing does not stop the others.

export async function forEachTenant<R>(
  job: (tenant: Tenant) => Promise<R>,
  only: (tenant: Tenant) => boolean = () => true
): Promise<Record<string, R | { error: string }>> {
  const results: Record<string, R | { error: string }> = {};
  for (const tenant of (await listActiveTenants()).filter(only)) {
    try {
      results[tenant.id] = await runWithTenant(tenant.id, () => job(tenant));
    } catch (error) {
      console.error("[cron] failed for a business", { tenant: tenant.id, error: String(error) });
      results[tenant.id] = { error: String(error) };
    }
  }
  return results;
}

/** Cron routes are called by Vercel with "Authorization: Bearer <CRON_SECRET>" (one for the platform) */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
