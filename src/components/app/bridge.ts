"use client";

// Talking to the Tuli app (mobil/, docs/mobilapp.md) from a page shown inside it. The app sets
// window.TuliApp before the page loads (its settings) and listens to postMessage. Outside the app
// these do nothing.

export interface TuliAppInfo {
  v: number;
  /** Face ID (or the code) to open the app */
  lock: boolean;
  /** The phone has Face ID or a code set up */
  canLock: boolean;
}

declare global {
  interface Window {
    TuliApp?: TuliAppInfo;
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

export const appInfo = (): TuliAppInfo | null => (typeof window !== "undefined" && window.TuliApp ? window.TuliApp : null);

/** How a touch feels on the phone: «valg» a tick (from one choice to the next), «lett» a light tap, «middels» a firmer one */
export type HapticKind = "valg" | "lett" | "middels";

export function tellApp(message: { tuli: "bedrifter" } | { tuli: "utlogget" } | { tuli: "lock"; on: boolean } | { tuli: "haptikk"; kind: HapticKind }) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

/** The app says its settings changed (after the page loaded) */
export const APP_EVENT = "tuliapp";

/**
 * A touch you can feel (Ryan 2026-11-30): in the Tuli app the phone's own haptics (expo-haptics, the
 * app 1.0.0 build 3 and later; older builds ignore it); in a browser on Android a short vibration;
 * on iPhone in Safari nothing, as Safari has no way to do it.
 */
export function haptic(kind: HapticKind) {
  if (typeof window === "undefined") return;
  if (window.ReactNativeWebView) return tellApp({ tuli: "haptikk", kind });
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(kind === "valg" ? 6 : kind === "lett" ? 10 : 18);
}
