import "server-only";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { revokeUnprovenAccountAccess } from "better-auth/db";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { NextResponse, type NextRequest } from "next/server";
import { connect } from "@/db/connect";
import { authSchema } from "@/db/auth-schema";
import { getSecret } from "@/lib/tenant/secrets";
import { safePath, STATE_COOKIE, STATE_PATH, verifyAssertion } from "./assertion";
import { rateLimitStorage } from "./rate-limit";
import type { AuthError, AuthResult, TenantAuth } from "./tenant-auth";

// Better Auth run by the platform for a business (docs/egen-innlogging.md, fase 3 og 4), in place of
// its Neon Auth when settings.auth is "tuli". The same users: it reads and writes the neon_auth
// tables in the business's own database (src/db/auth-schema.ts), and the passwords Neon stored
// work as they are. Sessions are cookies on the business's own address, as before, so a login at
// one business is never valid at another. «Fortsett med Google» goes through Tuli-konto on
// app.tuli.no (src/app/api/start/konto/route.ts), which sends back a signed note
// (src/lib/auth/assertion.ts) to /api/auth/tuli-konto/callback here. No Google keys per business.
//
// No import of src/lib/tenant/context.ts: the proxy uses this too. E-mails with codes are sent
// by the caller's sendOtp (src/lib/auth/otp-email.ts); the proxy only checks sessions.

export type SendOtp = (input: { tenantId: string; email: string; otp: string; type: "sign-in" | "email-verification" | "forget-password" | "change-email" }) => Promise<void>;

/** The business's own address for a Host header: https, or http for <id>.localhost in development */
export function businessOrigin(rawHost: string): string {
  const host = rawHost.trim().toLowerCase().replace(/\.$/, "");
  const local = process.env.NODE_ENV === "development" && /(^|\.)localhost(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

const asError = (e: unknown): AuthError =>
  e instanceof APIError ? { status: e.statusCode, code: (e.body as { code?: string } | undefined)?.code, message: e.message } : { message: e instanceof Error ? e.message : String(e) };

/** Takes the note from Tuli-konto, and logs the person in at this business */
function tuliKontoCallback(tenantId: string, origin: string): BetterAuthPlugin {
  return {
    id: "tuli-konto",
    endpoints: {
      tuliKontoCallback: createAuthEndpoint("/tuli-konto/callback", { method: "GET" }, async (ctx) => {
        const fail = (reason: string) => {
          console.warn("[tuli-konto] note refused", { tenantId, reason });
          throw ctx.redirect(`/admin/logg-inn?feil=google&error=${encodeURIComponent(`tuli_konto_${reason}`)}`);
        };
        const key = process.env.PLATFORM_AUTH_SECRET?.trim();
        const token = typeof ctx.query?.token === "string" ? ctx.query.token : "";
        if (!key || !token) return fail("missing");
        const a = verifyAssertion(token, key, { bedrift: tenantId, origin });
        if ("error" in a) return fail(a.error);
        // Only in the browser that pressed «Fortsett med Google» here: a note sent in a link logs nobody in
        const started = ctx.getCookie(STATE_COOKIE);
        ctx.setCookie(STATE_COOKIE, "", { path: STATE_PATH, maxAge: 0 });
        if (!started || started !== a.state) return fail("state");
        // A database without the login tables, or one that is asleep: back to the login with a reason,
        // never a bare 500 (tulitest 2026-11-29: it had borrowed another business's Neon Auth, so its
        // own database had no neon_auth tables)
        try {
          const marker = `tuli-konto-note:${a.nonce}`;
          const internal = ctx.context.internalAdapter;
          if (await internal.findVerificationValue(marker)) return fail("used");
          await internal.createVerificationValue({ identifier: marker, value: "brukt", expiresAt: new Date(a.exp * 1000) });

          const email = a.email.trim().toLowerCase();
          let found = await internal.findUserByEmail(email, { includeAccounts: true });
          if (found?.user && !found.user.emailVerified) {
            // Google has confirmed the address. A user with it that was never confirmed may have been made by
            // someone else (sign-up with e-mail and password needs no proof), so its password, links and
            // sessions go before it becomes this person's (Better Auth does the same after a code on e-mail)
            await revokeUnprovenAccountAccess(ctx, found.user.id);
            found = await internal.findUserByEmail(email, { includeAccounts: true });
          }
          let user = found?.user;
          if (!user) {
            user = await internal.createUser(
              { email, name: a.name || email.split("@")[0], image: a.image, emailVerified: true },
              { method: "oauth", oauth: { providerId: "google" } }
            );
          }
          if (!found?.accounts.some((acc) => acc.providerId === "google")) {
            await internal.linkAccount({ userId: user.id, providerId: "google", accountId: a.sub });
          }
          const session = await internal.createSession(user.id);
          await setSessionCookie(ctx, { session, user });
        } catch (e) {
          // fail() above: its redirect goes on as it is
          if (e instanceof APIError) throw e;
          console.error("[tuli-konto] could not log in", { tenantId, message: e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : String(e) });
          return fail("database");
        }
        throw ctx.redirect(safePath(a.neste, "/admin"));
      }),
    },
  };
}

async function create(tenantId: string, origin: string, sendOtp: SendOtp | null) {
  const [url, secret] = await Promise.all([getSecret(tenantId, "DATABASE_URL"), getSecret(tenantId, "NEON_AUTH_COOKIE_SECRET")]);
  if (!url || !secret) return null;
  const db = connect(url, authSchema);
  return betterAuth({
    appName: tenantId,
    baseURL: origin,
    basePath: "/api/auth",
    // The business's own cookie secret from the register (made when it was set up)
    secret,
    trustedOrigins: [origin],
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema, transaction: false }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    advanced: {
      // Neon's tables have uuid ids. Better Auth must know that, and not just be given a function: it derives some
      // ids itself (1.7), in another form unless this says "uuid". The rest are made in src/db/auth-schema.ts.
      database: { generateId: "uuid" },
      cookiePrefix: "tuli",
      // The client's address is read only for the limits on attempts (rate-limit.ts, hashed there); it is taken
      // off the session before it is stored (databaseHooks below), so no IP address is kept. Vercel sets
      // x-forwarded-for to the client's address. (With disableIpTracking Better Auth turned the limits off.)
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    rateLimit: { enabled: process.env.NODE_ENV === "production", customStorage: rateLimitStorage(db) },
    databaseHooks: {
      session: {
        create: { before: async (session) => ({ data: { ...session, ipAddress: null } }) },
        update: { before: async (session) => ({ data: { ...session, ipAddress: null } }) },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 10 * 60,
        async sendVerificationOTP({ email, otp, type }) {
          if (!sendOtp) throw new Error("Kan ikke sende e-post herfra");
          await sendOtp({ tenantId, email, otp, type });
        },
      }),
      tuliKontoCallback(tenantId, origin),
      nextCookies(),
    ],
  });
}

type Instance = NonNullable<Awaited<ReturnType<typeof create>>>;
type RateLimitStore = ReturnType<typeof rateLimitStorage>;
/** Password tries from the forms, per e-mail */
export const PASSWORD_LIMIT = { window: 60, max: 5 };
const instances = new Map<string, Promise<Instance | null>>();

/** The platform's Better Auth for a business on one of its addresses */
export async function betterAuthFor(tenantId: string, rawHost: string, sendOtp: SendOtp | null): Promise<Instance | null> {
  const origin = businessOrigin(rawHost);
  // The cookie secret is part of the key (simulering 2026-11-29): a business set up again under the same
  // address («npm run sim -- reset», then «new») gets a new secret, and an instance made with the old one
  // cannot read the new cookies, so the owner logged in and was sent back to the login.
  const secret = (await getSecret(tenantId, "NEON_AUTH_COOKIE_SECRET")) ?? "";
  const key = `${tenantId} ${origin} ${sendOtp ? "app" : "proxy"} ${secret}`;
  let p = instances.get(key);
  if (!p) {
    p = create(tenantId, origin, sendOtp);
    instances.set(key, p);
    // A business without keys yet may get them later
    p.then((i) => i ?? instances.delete(key)).catch(() => instances.delete(key));
  }
  return p;
}

/** The same shape as Neon Auth's server object (src/lib/auth/tenant-auth.ts) */
export function asTenantAuth(auth: Instance, readHeaders: () => Promise<Headers>): TenantAuth {
  const call = async (fn: (h: Headers) => Promise<unknown>): Promise<AuthResult> => {
    try {
      return { data: await fn(await readHeaders()) };
    } catch (e) {
      return { error: asError(e) };
    }
  };
  // Password login from the platform's own forms runs auth.api directly, which skips Better Auth's limit (it only
  // counts requests through /api/auth): the same limit here, per e-mail, in the same store (sikkerhetsgjennomgangen
  // 2026-12-16). Five tries a minute for one address; a code on e-mail or Google still works meanwhile.
  const limited = async (path: string, email: string): Promise<AuthResult | null> => {
    const rl = (auth.options as { rateLimit?: { enabled?: boolean; customStorage?: { consume?: RateLimitStore["consume"] } } }).rateLimit;
    if (!rl?.enabled || !rl.customStorage?.consume) return null;
    const { allowed, retryAfter } = await rl.customStorage.consume(`${path}|${email.trim().toLowerCase()}`, PASSWORD_LIMIT);
    return allowed ? null : { error: { status: 429, code: "TOO_MANY_REQUESTS", message: `Prøv igjen om ${retryAfter ?? PASSWORD_LIMIT.window} sekunder` } };
  };
  return {
    kind: "tuli",
    getSession: async () => {
      const s = await auth.api.getSession({ headers: await readHeaders() }).catch(() => null);
      return { data: s ? { user: s.user, session: s.session } : null };
    },
    signIn: { email: async (body) => (await limited("sign-in", body.email)) ?? call((headers) => auth.api.signInEmail({ body, headers })) },
    signUp: { email: async (body) => (await limited("sign-up", body.email)) ?? call((headers) => auth.api.signUpEmail({ body, headers })) },
    signOut: () => call((headers) => auth.api.signOut({ headers })),
    updateUser: (body) => call((headers) => auth.api.updateUser({ body, headers })),
    listAccounts: async () => ({ data: await auth.api.listUserAccounts({ headers: await readHeaders() }).catch(() => []) }),
    handler: () => ({ GET: (request) => auth.handler(request), POST: (request) => auth.handler(request) }),
    middleware:
      ({ loginUrl }) =>
      async (request: NextRequest) => {
        const s = await auth.api.getSession({ headers: request.headers }).catch(() => null);
        if (s) return NextResponse.next({ request: { headers: request.headers } });
        return NextResponse.redirect(new URL(loginUrl, request.url));
      },
  };
}
