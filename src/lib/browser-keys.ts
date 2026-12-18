import { oldBrowserKey } from "@/closed/old-browser-keys";

// What the public pages keep in the visitor's browser (localStorage), each under one name. No cookies.

export const BROWSER_KEYS = {
  /** The cart (src/hooks/useCart.ts) */
  cart: "tuli-cart",
  /** The answer about statistics cookies (src/lib/analytics.ts) */
  consent: "tuli-consent",
  /** The pickup point chosen in the cart, for next time */
  pickupPoint: "tuli-pickup-point",
  /** That a purchase has been counted in Analytics, so a reload does not count it again */
  purchase: (orderId: number) => `tuli-purchase-${orderId}`,
} as const;

/**
 * Moves what was kept under an older name (src/closed/old-browser-keys.ts) over to this one, and removes the
 * old. What is already under the new name wins. Only in the browser; without storage it does nothing.
 */
export function moveOldKey(key: string): void {
  if (typeof window === "undefined") return;
  const old = oldBrowserKey(key);
  if (!old) return;
  try {
    const value = localStorage.getItem(old);
    if (value === null) return;
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    localStorage.removeItem(old);
  } catch {
    // Blocked storage: nothing was kept under either name
  }
}
