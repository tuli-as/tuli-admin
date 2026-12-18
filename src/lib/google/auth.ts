import "server-only";
import { createSign } from "node:crypto";
import { tenantSecret } from "@/lib/tenant/context";

// Access to Google's APIs (Analytics Data, Search Console) with a service account: a robot user
// given read access to the business's Analytics property and Search Console site.
//
// Per business, in the register:
//   GOOGLE_SERVICE_ACCOUNT_KEY   the service account's JSON key, as downloaded (or base64 of it)

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

export class GoogleApiError extends Error {}

async function serviceAccount(): Promise<ServiceAccount | null> {
  const raw = await tenantSecret("GOOGLE_SERVICE_ACCOUNT_KEY");
  if (!raw) return null;
  try {
    const json = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as ServiceAccount;
    return json.client_email && json.private_key ? json : null;
  } catch {
    return null;
  }
}

export const isGoogleConfigured = async () => (await serviceAccount()) !== null;

/** The service account's e-mail, to give it access in Analytics and Search Console */
export const serviceAccountEmail = async () => (await serviceAccount())?.client_email ?? null;

const base64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** Access tokens per service account and scope (businesses may use different service accounts) */
const tokens = new Map<string, { value: string; expires: number }>();

async function accessToken(scope: string): Promise<string> {
  const account = await serviceAccount();
  if (!account) throw new GoogleApiError("Google er ikke koblet til.");
  const cacheKey = `${account.client_email} ${scope}`;
  const cached = tokens.get(cacheKey);
  if (cached && cached.expires > Date.now() + 60_000) return cached.value;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(
    JSON.stringify({ iss: account.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })
  )}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key.replace(/\\n/g, "\n"));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${base64url(signature)}` }),
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("[google] token refused", { status: response.status, body: (await response.text()).slice(0, 300) });
    throw new GoogleApiError("Google godtok ikke nøkkelen til tjenestekontoen.");
  }
  const data = (await response.json()) as { access_token: string; expires_in: number };
  tokens.set(cacheKey, { value: data.access_token, expires: Date.now() + data.expires_in * 1000 });
  return data.access_token;
}

/** A POST to a Google API with the service account */
export const googlePost = <T>(url: string, scope: string, body: unknown) => googleFetch<T>(url, scope, body);

/** A GET from a Google API with the service account */
export const googleGet = <T>(url: string, scope: string) => googleFetch<T>(url, scope);

async function googleFetch<T>(url: string, scope: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${await accessToken(scope)}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    console.error("[google] request failed", { url, status: response.status, body: text.slice(0, 500) });
    let message = "";
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? "";
    } catch {
      // not JSON
    }
    throw new GoogleApiError(
      response.status === 403
        ? "Tjenestekontoen har ikke tilgang. Legg den til som bruker (se under)."
        : message || `Google svarte ${response.status}.`
    );
  }
  return JSON.parse(text) as T;
}
