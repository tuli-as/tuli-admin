import { createHmac, timingSafeEqual } from "node:crypto";

// The owner's preview, as the proxy sees it (sikkerhetsgjennomgangen 2026-12-16). Draft mode's own cookie
// (__prerender_bypass) can only be checked by draftMode() on the server, so the proxy trusted any cookie with that
// name and showed the pages of functions the business hides from its visitors. /api/forhandsvisning sets this one
// next to it, signed with PLATFORM_AUTH_SECRET for the business, and the proxy checks it.

export const PREVIEW_COOKIE = "tuli-forhandsvisning";
export const PREVIEW_SECONDS = 12 * 60 * 60;

const mac = (key: string, payload: string) => createHmac("sha256", key).update(`tuli-forhandsvisning:v1:${payload}`).digest("base64url");

export function signPreview(tenantId: string, key: string, now = Date.now()): string {
  if (key.length < 32) throw new Error("PLATFORM_AUTH_SECRET is too short");
  const payload = `${tenantId}.${Math.floor(now / 1000) + PREVIEW_SECONDS}`;
  return `${payload}.${mac(key, payload)}`;
}

/** Whether the cookie is the owner's preview of this business, signed and not run out */
export function verifyPreview(value: string | undefined | null, key: string | undefined, tenantId: string, now = Date.now()): boolean {
  if (!value || !key || key.length < 32) return false;
  const i = value.lastIndexOf(".");
  const payload = value.slice(0, i);
  const [id, exp, extra] = payload.split(".");
  if (i < 0 || extra !== undefined || id !== tenantId || !/^\d+$/.test(exp ?? "")) return false;
  const given = Buffer.from(value.slice(i + 1));
  const want = Buffer.from(mac(key, payload));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return false;
  return Number(exp) * 1000 > now;
}
