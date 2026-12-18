import { localPath } from "@/lib/safe-path";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// The note Tuli-konto (app.tuli.no) gives a business after «Fortsett med Google»: who Google says
// logged in, for which business and which of its addresses, valid for two minutes and once. Signed
// with HMAC-SHA256 and the platform's PLATFORM_AUTH_SECRET; both ends run in the platform, so the
// key never leaves it. Pure code, no server.

export interface TuliAssertion {
  v: 1;
  /** The business (tenant id) the note is for */
  bedrift: string;
  /** The business's address the owner came from, and goes back to */
  origin: string;
  /** Where to land afterwards: a path on that address */
  neste: string;
  /** Google's account id (sub) */
  sub: string;
  email: string;
  name: string;
  image: string | null;
  /**
   * The random value «Fortsett med Google» left in a cookie in the browser that started (STATE_COOKIE). The
   * business only accepts the note in that browser, so nobody can log someone else in as themself with a link.
   */
  state: string;
  /** Seconds since 1970 */
  exp: number;
  nonce: string;
}

export const ASSERTION_SECONDS = 120;

/** The cookie on the business's address with the state, only sent to the callback */
export const STATE_COOKIE = "tuli-konto-state";
export const STATE_PATH = "/api/auth/tuli-konto";
/** Long enough for Google and choosing an account */
export const STATE_SECONDS = 15 * 60;
export const isState = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{22,64}$/.test(value);
export const newState = () => randomBytes(24).toString("base64url");

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const mac = (key: string, payload: string) => createHmac("sha256", key).update(`tuli-konto:v1:${payload}`).digest();

export function signAssertion(a: Omit<TuliAssertion, "v" | "exp" | "nonce">, key: string, now = Date.now()): string {
  if (key.length < 32) throw new Error("PLATFORM_AUTH_SECRET is too short");
  const full: TuliAssertion = { v: 1, ...a, exp: Math.floor(now / 1000) + ASSERTION_SECONDS, nonce: randomBytes(16).toString("base64url") };
  const payload = b64(JSON.stringify(full));
  return `${payload}.${b64(mac(key, payload))}`;
}

/** The note, or why it is not valid for this business and address */
export function verifyAssertion(token: string, key: string, expect: { bedrift: string; origin: string }, now = Date.now()): TuliAssertion | { error: string } {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return { error: "malformed" };
  const given = Buffer.from(sig, "base64url");
  const want = mac(key, payload);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return { error: "signature" };
  let a: TuliAssertion;
  try {
    a = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as TuliAssertion;
  } catch {
    return { error: "malformed" };
  }
  if (a.v !== 1) return { error: "version" };
  if (a.exp * 1000 < now) return { error: "expired" };
  if (a.bedrift !== expect.bedrift) return { error: "business" };
  if (a.origin !== expect.origin) return { error: "origin" };
  if (!a.email || !a.sub || !a.nonce || !isState(a.state)) return { error: "malformed" };
  return a;
}

/** Only paths on the business's own address, never another site */
export const safePath = (p: string | null | undefined, fallback = "/admin") => localPath(p, fallback);
