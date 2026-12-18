import { goLiveHref } from "@/lib/live/rules";
import type { TenantModules } from "@/lib/tenant/types";

// What must be in place before the customers can use a function (Ryan 2026-11-28): a switch alone does
// not make a shop. Each plugin makes its own list (`ready` in src/plugins/<id>/admin.ts) from the numbers
// here, counted from the business's own data (funksjoner/readiness-data.ts), and each item links to where
// it is done. The helpers below are the core's, for the plugins to use.

/** What is in place, counted from the business's own data */
export interface Readiness {
  payment: boolean;
  /** The business is live (src/lib/live/rules.ts) */
  live: boolean;
  /** The website is published */
  published: boolean;
  shipping: boolean;
  products: number;
  /** Published products without a packed weight (src/plugins/shop/shared/parcel.ts) */
  noWeight: number;
  pages: number;
  articles: number;
  campaigns: number;
  codes: number;
  staff: number;
  services: number;
  treatments: number;
  courses: number;
  recipients: number;
}

export interface ReadyItem {
  label: string;
  done: boolean;
  href: string;
  /** Not needed, but most will want it (card payment for booking) */
  optional?: true;
}

/** What a plugin's list may depend on besides the numbers */
export interface ReadyContext {
  modules: TenantModules;
  /** The industry's word for what is on the price list («Behandlinger», «Tjenester», words.ts) */
  services: string;
}

/** Gone live and published */
export const live = (r: Readiness): ReadyItem => ({
  label: !r.live ? "Gå live, så kundene kan bruke det" : !r.published ? "Publiser nettsiden" : "Nettsiden er live",
  done: r.live && r.published,
  href: r.live ? "/admin/nettside" : goLiveHref(),
});

/** Card payment set up; optional where the customers can also pay where they come */
export const payment = (r: Readiness, optional?: true): ReadyItem => ({
  label: optional ? "Betaling med kort (hvis kundene skal betale på nett)" : "Sett opp betaling med kort",
  done: r.payment,
  href: "/admin/betaling",
  ...(optional && { optional }),
});

/** At least one of something */
export const some = (n: number, none: string, any: (n: number) => string, href: string): ReadyItem => ({ label: n ? any(n) : none, done: n > 0, href });

/** The services word in lower case, and one of them («tjeneste», «behandling») */
export function serviceWords(services: string) {
  const lower = services.toLowerCase();
  const one = ({ tjenester: "tjeneste", behandlinger: "behandling" } as Record<string, string>)[lower] ?? lower;
  return { lower, one };
}
