import { isLive } from "@/lib/live/rules";
import { SITE_ROOT } from "./hosts";
import type { Tenant } from "./registry";

// Which businesses get their public pages built together with a deploy, so the first visitor after it
// does not wait. Everyone else's pages are made on the first visit and kept, and look the same.

/** At most this many, the oldest first, so a build does not grow with every new business */
export const MAX_PREBUILT = 10;

/** Tuli's own addresses and test addresses; anything else is the business's own domain */
const SHARED_HOST = new RegExp(`(^|\\.)(${SITE_ROOT.replaceAll(".", "\\.")}|vercel\\.app|localhost)$`);

/** Open to visitors on a domain of its own */
export function isPrebuilt(t: Pick<Tenant, "status" | "sitePublished" | "domains" | "createdVia" | "plan" | "settings">): boolean {
  return t.status === "active" && t.sitePublished && isLive(t) && t.domains.some((host) => !SHARED_HOST.test(host));
}
