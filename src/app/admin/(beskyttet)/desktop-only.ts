// Pages that are only for a larger screen (Ryan 2026-11-28): editing the website and setting things up.
// They are not in the menu on phones, and a phone that opens one is told to use a larger screen
// (AdminRail). A plain module, so the server pages (Kom i gang, the checklists) can say it before the tap.

const DESKTOP_ONLY = ["/admin/nettside", "/admin/sider", "/admin/blogg", "/admin/garden", "/admin/funksjoner/alle", "/admin/rapport", "/admin/booking/oppsett", "/admin/kasse/oppsett", "/admin/betaling", "/admin/tilganger"];

/** Whether the page behind an address (with or without #part or ?query) needs a larger screen */
export function desktopOnly(href: string): boolean {
  const path = href.replace(/[?#].*$/, "");
  return DESKTOP_ONLY.some((p) => path === p || path.startsWith(`${p}/`));
}

/** The note shown before the tap on phones and tablets (the wall in AdminRail says the same) */
export const DESKTOP_NOTE = "Gjøres på PC eller nettbrett";

// Not in the Tuli app (docs/mobilapp.md): buying and changing the subscription. Apple and Google want
// purchases in an app to go through them, so the app shows a note there instead, with no link.
const NOT_IN_APP = ["/admin/abonnement", "/admin/ga-live"];

export function notInApp(href: string): boolean {
  const path = href.replace(/[?#].*$/, "");
  return NOT_IN_APP.some((p) => path === p || path.startsWith(`${p}/`));
}
