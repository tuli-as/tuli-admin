import type { SearchItem } from "@/lib/admin/search-index";
import type { TenantPlan, TenantSettings } from "@/lib/tenant/types";

// What a subscription to whoever runs the platform adds to the admin (docs/apent-og-lukket.md, steg 3). Tuli's own is
// in src/lib/billing and registers itself in src/closed/subscription.ts; without one, every business is live and
// nothing here is shown.

/** What decides whether a business is live */
export interface LiveTenant {
  createdVia: "registrering" | "manuell";
  settings: Pick<TenantSettings, "free" | "test" | "billing">;
}

/** What the business was about to do when it had to go live first, so it carries on there afterwards */
export type GoLiveFor = "publiser" | "betaling" | "nyhetsbrev" | "domene";

/** The part of it that only looks at the business: pure, so it can be used anywhere */
export interface Subscription {
  /** May publish, take payment, use its own domain and send to its customers */
  isLive(tenant: LiveTenant): boolean;
  /** Where the business goes live */
  goLiveHref(next?: GoLiveFor): string;
  /** The line on every admin page, or null: only when something is wrong */
  notice(tenant: LiveTenant & { plan: TenantPlan }): { tone: "danger" | "warn"; text: string; link: { label: string; href: string } } | null;
  /** The card under Innstillinger, for a business that signed up itself */
  card: { href: string; title: string; text: string; status(tenant: LiveTenant & { plan: TenantPlan }): { ok: boolean; label: string } | undefined };
  /** Its pages in the admin's search */
  search: readonly SearchItem[];
}

/** What it must be told about. Server only. */
export interface SubscriptionEvents {
  /** Someone was given or lost access to the admin of the business of the request */
  usersChanged(): Promise<unknown>;
  /** The business is about to be deleted by its owner: throws when it must not go on */
  businessDeleted(tenant: { settings: TenantSettings }): Promise<void>;
}
