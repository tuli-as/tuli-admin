import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import type { useRouter } from "next/navigation";
import { NO_PREFETCH } from "@/plugins/registry";

// Fetching an admin page ahead, whole (with its data), so that a click on it shows the page at once
// instead of after a trip to the server (about a quarter of a second, nearly all of it the network).
// Next keeps a page fetched like this for up to five minutes; AdminRail fetches fresh data right after
// showing one that is not brand new, so what is shown is never left old (2026-11-21).

type Router = ReturnType<typeof useRouter>;

/** When each address was last fetched ahead (in this tab) */
const fetchedAt = new Map<string, number>();

/** Admin pages only: not other sites, the public pages, the login page or files (the CSV exports) */
export function isAdminPage(href: string): boolean {
  return href.startsWith("/admin") && !href.startsWith("/admin/logg-inn") && !/\.[a-z0-9]+($|\?)/i.test(href);
}

/**
 * Pages that may be fetched before anyone has asked for them. Never those of a function that says
 * so in its manifest (`noPrefetch`): where opening a page is written in a log, nothing shall happen that no one did.
 */
export function canPrefetch(href: string): boolean {
  const path = href.split(/[?]/)[0];
  return isAdminPage(href) && !NO_PREFETCH.some((r) => path === r || path.startsWith(`${r}/`));
}

/** Fetch the page ahead, unless that was done in the last `freshMs` */
export function prefetchPage(router: Router, href: string, freshMs = 20_000): void {
  if (!canPrefetch(href)) return;
  const last = fetchedAt.get(href);
  if (last && Date.now() - last < freshMs) return;
  fetchedAt.set(href, Date.now());
  router.prefetch(href, { kind: PrefetchKind.FULL });
}

/** Milliseconds since the address was fetched ahead, or null when it was not */
export function prefetchedAge(href: string): number | null {
  const last = fetchedAt.get(href);
  return last ? Date.now() - last : null;
}

/**
 * Forget what was fetched ahead: router.refresh() (and a server action that changes data) empties Next's
 * store of pages, so they have to be fetched again before they can show at once.
 */
export function forgetPrefetched(): void {
  fetchedAt.clear();
}
