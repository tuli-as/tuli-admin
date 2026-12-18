import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { APP_HOST } from "@/lib/tenant/hosts";

// Stripe Connect with OAuth for businesses that already have their own Stripe account (Standard),
// such as those set up by Tuli (Ryan 2026-11-27): the owner logs in to their own Stripe and allows
// Tuli, and keeps the account, its history, payouts and payment methods. Payments then go through
// Tuli's platform key with Stripe-Account set to that account (src/lib/stripe/config.ts).
// https://docs.stripe.com/connect/oauth-reference
//
// Stripe sends the owner back to one address on the platform, registered in Tuli's Stripe (Settings →
// Connect → Onboarding options → OAuth): https://app.tuli.no/api/stripe/oauth. Which business it is
// travels in `state`, signed with PLATFORM_SECRET_KEY and valid for 30 minutes, so nobody can connect
// an account to a business they are not admin of.

const TTL_MS = 30 * 60_000;

export const STRIPE_OAUTH_REDIRECT = process.env.STRIPE_CONNECT_REDIRECT_URI || `https://${APP_HOST}/api/stripe/oauth`;

export function stripeConnectClientId(): string | null {
  return process.env.STRIPE_CONNECT_CLIENT_ID || null;
}

function key(): Buffer {
  const raw = process.env.PLATFORM_SECRET_KEY;
  if (!raw) throw new Error("PLATFORM_SECRET_KEY is not set");
  return Buffer.from(raw, "base64");
}

const sign = (body: string) => createHmac("sha256", key()).update(`stripe-oauth:${body}`).digest("base64url");

export interface OAuthState {
  /** The business */
  tenant: string;
  /** The admin who started it */
  by: string;
  expires: number;
}

export function makeState(tenant: string, by: string): string {
  const body = Buffer.from(JSON.stringify({ tenant, by, expires: Date.now() + TTL_MS, n: randomBytes(9).toString("base64url") })).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** The business and admin in a state Stripe sent back, or null when it is not ours or too old */
export function readState(state: string | null): OAuthState | null {
  if (!state) return null;
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as OAuthState;
    return typeof s.tenant === "string" && typeof s.by === "string" && s.expires > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/**
 * The state is also bound to the browser that started (sikkerhetsgjennomgangen 2026-12-16): the admin goes through
 * our own redirect address first (startUrl), which leaves a cookie with a hash of the state there, and the answer from
 * Stripe is only used in that browser. Then nobody can send a link that connects the receiver's Stripe account to
 * their own business.
 */
export const OAUTH_COOKIE = "tuli-stripe-oauth";
export const OAUTH_COOKIE_SECONDS = TTL_MS / 1000;
export const stateHash = (state: string) => createHash("sha256").update(`stripe-oauth-cookie:${state}`).digest("base64url");

/** Our own address that sets the cookie and sends on to Stripe (src/app/api/stripe/oauth/route.ts) */
export function startUrl(state: string, email?: string): string {
  const q = new URLSearchParams({ start: state });
  if (email) q.set("epost", email);
  return `${STRIPE_OAUTH_REDIRECT}?${q}`;
}

/** Where the owner logs in to their own Stripe and allows Tuli */
export function authorizeUrl(state: string, email?: string): string {
  const q = new URLSearchParams({ response_type: "code", client_id: stripeConnectClientId() ?? "", scope: "read_write", redirect_uri: STRIPE_OAUTH_REDIRECT, state });
  if (email) q.set("stripe_user[email]", email);
  return `https://connect.stripe.com/oauth/authorize?${q}`;
}
