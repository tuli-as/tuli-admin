// Shared by src/proxy.ts and the server code that reads the business from the request.

/** Request header with the business id, always set by the proxy (any value from the browser is overwritten) */
export const TENANT_HEADER = "x-tenant";
/**
 * The functions the business has hidden from its visitors while it builds them (settings.hiddenOnSite,
 * Ryan 2026-11-29), set by src/proxy.ts on the website's pages only; getTenant leaves them out of the
 * modules there, except in the owner's preview.
 */
export const HIDDEN_HEADER = "x-tuli-skjult";
/** The admin address asked for, set by the proxy (never the browser's), so a page can check the person's role (src/lib/auth/roles.ts) */
export const PATH_HEADER = "x-tuli-sti";
