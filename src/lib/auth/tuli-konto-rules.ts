import { APP_HOST, APP_HTTPS_HOSTS, testHostFor } from "@/lib/tenant/hosts";

// Pure rules for Tuli-konto (src/lib/auth/tuli-konto.ts), testable without a server.

/**
 * The origin Tuli-konto answers on for a Host header (with port), or null when this host is not
 * Tuli-konto's. app.localhost (any port) only in development, over http.
 */
export function kontoOrigin(rawHost: string, development: boolean): string | null {
  const host = rawHost.trim().toLowerCase().replace(/\.$/, "");
  if (APP_HTTPS_HOSTS.includes(host)) return `https://${host}`;
  if (development && /^app\.localhost(:\d+)?$/.test(host)) return `http://${host}`;
  return null;
}

const CALLBACK = "/api/auth/callback/google";

/**
 * Where Google sends people back for an origin. Google only accepts public domains, and plain
 * localhost: on this machine it is http://localhost:<port>, and the proxy sends it on to
 * app.localhost (localCallbackTarget), where the login was started.
 */
export function googleRedirectURI(origin: string): string {
  const local = /^http:\/\/app\.localhost(:\d+)?$/.exec(origin);
  return local ? `http://localhost${local[1] ?? ""}${CALLBACK}` : `${origin}${CALLBACK}`;
}

/** The addresses Google must accept as redirect URIs, for the OAuth client in Google Cloud */
export const GOOGLE_REDIRECT_URIS = [...APP_HTTPS_HOSTS.map((h) => `https://${h}`), "http://app.localhost:3000"].map(googleRedirectURI);

/**
 * In development: Google's answer on localhost:<port>/api/auth/callback/google, sent on to the
 * same path on app.localhost:<port>, where Tuli-konto has its cookies. Null for everything else.
 */
export function localCallbackTarget(rawHost: string, pathname: string, development: boolean): string | null {
  if (!development || pathname !== CALLBACK) return null;
  const m = /^localhost(:\d+)?$/.exec(rawHost.trim().toLowerCase());
  return m ? `http://app.localhost${m[1] ?? ""}${CALLBACK}` : null;
}

type TokenFields = {
  accessToken?: string | null;
  refreshToken?: string | null;
  idToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  refreshTokenExpiresAt?: Date | null;
};

/**
 * An account row without Google's tokens: Tuli-konto only needs to know who logged in, never to
 * call Google on their behalf, so the tokens are never stored.
 */
export function withoutTokens<T extends TokenFields>(account: T): T {
  return { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };
}

/**
 * Where Tuli-konto is, seen from a business's address: app.localhost on this machine, and app.tuli.no
 * otherwise. Also from a business's test address (<id>-plattform-test.vercel.app), so a test shows what
 * the business's own domain will: Google names app.tuli.no. It went to app-plattform-test.vercel.app
 * until app.tuli.no was in place, and Google then named that address (Ryan's test of tulitest 2026-11-29).
 */
export function kontoOriginFor(businessHost: string): string {
  const host = businessHost.trim().toLowerCase();
  const local = /\.localhost(:\d+)?$/.exec(host);
  if (local) return `http://app.localhost${local[1] ?? ""}`;
  return `https://${APP_HOST}`;
}

/**
 * Whether Tuli-konto may send a note back to this address for this business: its own domains
 * (https), its test address, and <id>.localhost on this machine. Never anyone else's.
 */
export function isBusinessOrigin(origin: string, tenantId: string, domains: string[], development: boolean): boolean {
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  if (u.origin !== origin) return false;
  if (u.protocol === "https:" && (domains.includes(u.hostname) || u.hostname === testHostFor(tenantId)) && !u.port) return true;
  return development && u.protocol === "http:" && u.hostname === `${tenantId}.localhost`;
}
