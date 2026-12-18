import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// «Åpne admin» in the platform's panel (app.tuli.no/drift/bedrifter/<id>, Ryan 2026-11-27): Tuli's
// people get into a business's admin without a login of their own there. Two signed values, both
// HMAC-SHA256 with the platform's PLATFORM_AUTH_SECRET (the key never leaves the platform):
//
// - the pass: made by the panel for one business and one of its addresses, valid for 60 seconds and
//   once, carried in the address to <business>/api/drift-inn (src/app/api/drift-inn/route.ts);
// - the session: the cookie that route sets on the business's address, valid for 8 hours, read by
//   the proxy (src/proxy.ts) and getAdmin (src/lib/auth/admin.ts). It names its row in the register
//   (drift_okter, src/lib/drift/okter.ts), and getAdmin only lets it in while the row is there, so
//   «Logg ut overalt» in the panel ends it at once (security review 2026-12-16, finding 16).
//
// Both only hold for an e-mail that is in PLATFORM_ADMIN_EMAILS when they are used, so removing a
// person there closes their way in at once. Never a password, never the business's own login: the
// session does not count as a fresh login (deleting the business) and does not open the journal.
// Pure code, no server: the proxy uses it too.

export const DRIFT_PASS_SECONDS = 60;
export const DRIFT_SESSION_SECONDS = 8 * 60 * 60;
export const DRIFT_COOKIE = "tuli-drift";

export interface DriftPass {
  v: 1;
  /** The business (tenant id) */
  bedrift: string;
  /** The business's address the pass is for */
  origin: string;
  email: string;
  name: string;
  /** Seconds since 1970 */
  exp: number;
  nonce: string;
}

export interface DriftSession {
  v: 1;
  /** Its row in the register (drift_okter) */
  okt: string;
  bedrift: string;
  email: string;
  name: string;
  exp: number;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const mac = (kind: string, key: string, payload: string) => createHmac("sha256", key).update(`tuli-drift-${kind}:v1:${payload}`).digest();

function sign(kind: string, value: object, key: string): string {
  if (key.length < 32) throw new Error("PLATFORM_AUTH_SECRET is too short");
  const payload = b64(JSON.stringify(value));
  return `${payload}.${b64(mac(kind, key, payload))}`;
}

function read<T>(kind: string, token: string, key: string): T | { error: string } {
  const [payload, sig, extra] = (token ?? "").split(".");
  if (!payload || !sig || extra !== undefined) return { error: "malformed" };
  const given = Buffer.from(sig, "base64url");
  const want = mac(kind, key, payload);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return { error: "signature" };
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return { error: "malformed" };
  }
}

const clean = (email: string) => email.trim().toLowerCase();

export function signDriftPass(p: { bedrift: string; origin: string; email: string; name: string }, key: string, now = Date.now()): string {
  const full: DriftPass = { v: 1, ...p, email: clean(p.email), exp: Math.floor(now / 1000) + DRIFT_PASS_SECONDS, nonce: randomBytes(16).toString("base64url") };
  return sign("pass", full, key);
}

/** The pass, or why it does not hold for this business, address and list of Tuli's people */
export function verifyDriftPass(token: string, key: string, expect: { bedrift: string; origin: string; allowed: string[] }, now = Date.now()): DriftPass | { error: string } {
  const p = read<DriftPass>("pass", token, key);
  if ("error" in p) return p;
  if (p.v !== 1) return { error: "version" };
  if (!p.exp || p.exp * 1000 < now) return { error: "expired" };
  if (p.bedrift !== expect.bedrift) return { error: "business" };
  if (p.origin !== expect.origin) return { error: "origin" };
  if (!p.email || !p.nonce) return { error: "malformed" };
  if (!expect.allowed.includes(clean(p.email))) return { error: "not-tuli" };
  return p;
}

export function signDriftSession(s: { okt: string; bedrift: string; email: string; name: string }, key: string, now = Date.now()): string {
  const full: DriftSession = { v: 1, ...s, email: clean(s.email), exp: Math.floor(now / 1000) + DRIFT_SESSION_SECONDS };
  return sign("okt", full, key);
}

/** The session from the cookie, or null unless it is valid here and the person is still one of Tuli's */
export function verifyDriftSession(value: string | undefined | null, key: string | undefined, expect: { bedrift: string; allowed: string[] }, now = Date.now()): DriftSession | null {
  if (!value || !key || key.length < 32) return null;
  const s = read<DriftSession>("okt", value, key);
  if ("error" in s) return null;
  if (s.v !== 1 || !s.exp || s.exp * 1000 < now) return null;
  // Made before the sessions had rows (2026-12-17): not valid any more, «Åpne admin» again
  if (typeof s.okt !== "string" || !s.okt) return null;
  if (s.bedrift !== expect.bedrift || !s.email) return null;
  if (!expect.allowed.includes(clean(s.email))) return null;
  return s;
}
