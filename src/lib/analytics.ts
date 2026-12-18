// Google Analytics 4, loaded only after the visitor has said yes to statistics cookies
// (ekomloven § 2-7b). The choice is kept in the browser; "Endre samtykke" in the footer reopens it.
//
// The measurement id (G-XXXXXXX) is the business's setting (analytics.gaId), passed to the
// components as gaId. Without it nothing loads and no banner is shown.

import { BROWSER_KEYS, moveOldKey } from "@/lib/browser-keys";

export type Consent = "granted" | "denied";

const KEY = BROWSER_KEYS.consent;
const EVENT = "tuli-consent-change";

export function readConsent(): Consent | null {
  moveOldKey(KEY);
  try {
    const value = localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function saveConsent(consent: Consent | null) {
  try {
    if (consent) localStorage.setItem(KEY, consent);
    else localStorage.removeItem(KEY);
  } catch {
    // Blocked storage: the choice lasts for this visit
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: consent }));
}

export function onConsentChange(listener: (consent: Consent | null) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<Consent | null>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

type Gtag = (...args: unknown[]) => void;

/**
 * Sends a GA4 event, only with consent. Analytics loads just after the page, so an event fired
 * before that waits a few seconds for it instead of being lost.
 */
export function track(event: string, params: Record<string, unknown> = {}, attempt = 0) {
  // Without consent, or when the business has no Analytics, gtag never loads and nothing is sent
  if (readConsent() !== "granted") return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (gtag) gtag("event", event, { currency: "NOK", ...params });
  else if (attempt < 20) setTimeout(() => track(event, params, attempt + 1), 500);
}

export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  item_variant?: string;
  price: number;
  quantity: number;
}
