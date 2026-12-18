import "server-only";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { getTenantId, runWithTenant } from "./context";

// Caching per business. Every cache key and tag gets the business id, so two businesses never
// share a cached result, and an admin change in one business only clears that business's cache.

export const tenantTag = (tenantId: string, tag: string) => `${tenantId}:${tag}`;

/**
 * unstable_cache per business. The function runs inside runWithTenant, so getDb() and the other
 * per-business helpers work inside it even though headers() is not allowed in a cache.
 */
export function tenantCache<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  keyParts: string[],
  options: { revalidate?: number | false; tags?: string[] } = {}
): (...args: A) => Promise<R> {
  return async (...args: A) => {
    const id = await getTenantId();
    const cached = unstable_cache((...a: A) => runWithTenant(id, () => fn(...a)), [id, ...keyParts], {
      revalidate: options.revalidate,
      tags: options.tags?.map((tag) => tenantTag(id, tag)),
    });
    return cached(...args);
  };
}

/** updateTag for the current business (server actions) */
export async function updateTenantTag(tag: string): Promise<void> {
  updateTag(tenantTag(await getTenantId(), tag));
}

/**
 * revalidatePath for a public path such as "/produkter". The public pages are served from
 * /sites/<business>/…, so the path is revalidated there, for the business the change was made in.
 * /admin and /api are not rewritten. Always awaited: the business comes from the request.
 */
export async function revalidateSitePath(path: string, type?: "layout" | "page"): Promise<void> {
  if (path.startsWith("/admin") || path.startsWith("/api")) {
    revalidatePath(path, type);
    return;
  }
  revalidatePath(`/sites/${await getTenantId()}${path === "/" ? "" : path}`, type);
}
