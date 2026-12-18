import "server-only";
import { getTenant } from "@/lib/tenant/context";
import { isSitePreview } from "@/lib/tenant/preview";
import { siteStatus } from "@/lib/tenant/site-status";
import type { GoLiveFor } from "./define";
import { goLiveHref, isLive } from "./rules";

// The line between building and being live (rules.ts, Ryan 2026-11-28): a business that is not live cannot
// publish, take payment, use its own domain or send to its customers. The admin actions send it to where it
// goes live; the public actions refuse.

/** Whether the business of the request is live */
export async function tenantIsLive(): Promise<boolean> {
  return isLive(await getTenant());
}

/** Where to send the admin first, or null when the business is live */
export async function goLiveUrl(next: GoLiveFor): Promise<string | null> {
  return (await tenantIsLive()) ? null : goLiveHref(next);
}

/**
 * For customers' actions (checkout, gift cards, bookings): an error message, or null when open. A
 * business that is not live, or whose site is not published, takes no orders or bookings; an admin in
 * the preview may still try them.
 */
export async function customerGate(): Promise<string | null> {
  const t = await getTenant();
  if (siteStatus(t) === "apen") return null;
  if (await isSitePreview()) return null;
  return isLive(t) ? "Nettsiden er ikke åpnet ennå." : "Nettsiden er stengt for øyeblikket.";
}
