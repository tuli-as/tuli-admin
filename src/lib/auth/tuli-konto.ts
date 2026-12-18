import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { kontoAccount, kontoSession, kontoUser, kontoVerification } from "@/db/platform-schema";
import { hasRegistry, platformDb } from "@/lib/tenant/registry";
import { googleRedirectURI, kontoOrigin, withoutTokens } from "./tuli-konto-rules";

// Tuli-konto: Tuli's own login on app.tuli.no (docs/egen-innlogging.md, fase 2). Better Auth run by
// us, with Tuli's own Google client, so Google sends people back to app.tuli.no and not to Neon.
// For now only «Fortsett med Google» in the sign-up at /start: it tells us who the owner is, with
// an e-mail Google has confirmed, before the business exists. Apart from every business's login:
// a login here is never a login at a business. Users are kept in the register (schema tuli_konto),
// without Google's tokens and without IP addresses.
//
// Off (null) without PLATFORM_GOOGLE_CLIENT_ID, PLATFORM_GOOGLE_CLIENT_SECRET, PLATFORM_AUTH_SECRET
// and the register; the sign-up then uses the code by e-mail only.

function keys() {
  const clientId = process.env.PLATFORM_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.PLATFORM_GOOGLE_CLIENT_SECRET?.trim();
  const secret = process.env.PLATFORM_AUTH_SECRET?.trim();
  return clientId && clientSecret && secret && hasRegistry() ? { clientId, clientSecret, secret } : null;
}

export const tuliKontoEnabled = () => keys() !== null;

function create(origin: string, k: NonNullable<ReturnType<typeof keys>>) {
  return betterAuth({
    appName: "Tuli",
    baseURL: origin,
    secret: k.secret,
    trustedOrigins: [origin],
    database: drizzleAdapter(platformDb(), {
      provider: "pg",
      schema: { user: kontoUser, session: kontoSession, account: kontoAccount, verification: kontoVerification },
      // Neon over HTTP has no transactions (src/db/connect.ts)
      transaction: false,
    }),
    emailAndPassword: { enabled: false },
    socialProviders: { google: { clientId: k.clientId, clientSecret: k.clientSecret, prompt: "select_account", redirectURI: googleRedirectURI(origin) } },
    // Only needed for the minutes the sign-up takes; it is ended when the business is set up
    session: { expiresIn: 60 * 60 * 24, updateAge: 60 * 60 },
    advanced: { cookiePrefix: "tuli-konto", ipAddress: { disableIpTracking: true } },
    databaseHooks: {
      account: {
        create: { before: async (account) => ({ data: withoutTokens(account) }) },
        update: { before: async (account) => ({ data: withoutTokens(account) }) },
      },
    },
    // Lets server actions set and clear the cookies (signOutKonto)
    plugins: [nextCookies()],
  });
}

const instances = new Map<string, ReturnType<typeof create>>();

/** Tuli-konto for a Host header, or null when it is off or this is not its address */
export function tuliKontoFor(rawHost: string) {
  const k = keys();
  const origin = kontoOrigin(rawHost, process.env.NODE_ENV === "development");
  if (!k || !origin) return null;
  let auth = instances.get(origin);
  if (!auth) instances.set(origin, (auth = create(origin, k)));
  return auth;
}

/** Tuli-konto for this request */
export async function tuliKonto() {
  return tuliKontoFor((await headers()).get("host") ?? "");
}

export interface GoogleOwner {
  name: string;
  email: string;
}

/** The person logged in with Google on app.tuli.no, when Google has confirmed the e-mail */
export async function googleOwner(): Promise<GoogleOwner | null> {
  const auth = await tuliKonto();
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  const user = session?.user;
  if (!user?.email || !user.emailVerified) return null;
  return { name: (user.name ?? "").trim(), email: user.email.trim().toLowerCase() };
}

/** Ends the login on app.tuli.no («Bytt konto», and once the business is set up) */
export async function signOutKonto(): Promise<void> {
  const auth = await tuliKonto();
  await auth?.api.signOut({ headers: await headers() }).catch(() => undefined);
}

/** Ends all of the person's Tuli-konto logins, in every browser, and this one's cookie (throws if it could not) */
export async function signOutKontoEverywhere(): Promise<void> {
  const auth = await tuliKonto();
  if (!auth) return;
  const h = await headers();
  await auth.api.revokeSessions({ headers: h });
  await auth.api.signOut({ headers: h }).catch(() => undefined);
}
