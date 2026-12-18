import { isLive } from "@/lib/live/rules";
import type { Tenant } from "./registry";

// Whether visitors see a business's website. Pure: the layout, the pages (visitors.ts), the sitemap and the API
// all ask here, so they agree. Closed, nothing of its content may be in an answer to a visitor.

/**
 * apen: open to everyone. upublisert: not published yet («Kommer snart»; the owner may preview it).
 * stengt: published, but the subscription to Tuli has ended («Midlertidig stengt», also for the owner).
 */
export type SiteStatus = "apen" | "upublisert" | "stengt";

export function siteStatus(t: Pick<Tenant, "sitePublished" | "createdVia" | "settings">): SiteStatus {
  if (!t.sitePublished) return "upublisert";
  return isLive(t) ? "apen" : "stengt";
}
