import { SUBSCRIPTION } from "@/closed/subscription";
import type { GoLiveFor, LiveTenant } from "./define";

// Whether a business is live: may publish, take payment, use its own domain and send to its customers. Pure, so it can
// be used anywhere. With a subscription (Tuli's: src/lib/billing/rules.ts) that decides; without one, every business is
// live, and only whether its website is published matters (src/lib/tenant/site-status.ts).

/** The businesses pay for the platform through a subscription, so the admin has pages for it */
export const HAS_SUBSCRIPTION = SUBSCRIPTION !== null;

export const isLive = (tenant: LiveTenant): boolean => SUBSCRIPTION?.isLive(tenant) ?? true;

/** Where the business goes live; the website's page where there is nothing to pay */
export const goLiveHref = (next?: GoLiveFor): string => SUBSCRIPTION?.goLiveHref(next) ?? "/admin/nettside";
