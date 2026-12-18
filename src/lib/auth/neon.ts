import "server-only";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import { getTenantById, hasRegistry } from "@/lib/tenant/registry";
import { getSecret } from "@/lib/tenant/secrets";
import { asTenantAuth, betterAuthFor, type SendOtp } from "./bedrift";
import type { TenantAuth } from "./tenant-auth";

// The login for a given business: its own Neon Auth, or (settings.auth = "tuli") Better Auth run by
// the platform on the same users (src/lib/auth/bedrift.ts). Separate from src/lib/auth/server.ts
// because src/proxy.ts uses it, and the proxy cannot import src/lib/tenant/context.ts
// (next/root-params is app-only). Each business has its own Neon project, so its own users, and
// its own NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET in the register. One instance per
// business, created lazily.

const instances = new Map<string, ReturnType<typeof createNeonAuth>>();

async function authKeys(tenantId: string): Promise<{ baseUrl: string; secret: string } | null> {
  const read = (key: string) => (hasRegistry() ? getSecret(tenantId, key) : Promise.resolve(process.env[key] ?? null));
  const [baseUrl, secret] = await Promise.all([read("NEON_AUTH_BASE_URL"), read("NEON_AUTH_COOKIE_SECRET")]);
  return baseUrl && secret ? { baseUrl: baseUrl.trim(), secret: secret.trim() } : null;
}

/** Neon Auth's server object, in the shape the platform uses */
function fromNeon(auth: ReturnType<typeof createNeonAuth>): TenantAuth {
  return Object.assign(auth as unknown as Omit<TenantAuth, "kind">, { kind: "neon" as const });
}

export interface AuthContext {
  /** The Host header, with port: the business's address */
  host: string;
  /** The request's headers, read when needed */
  readHeaders: () => Promise<Headers>;
  /** Sends codes by e-mail (the app side); null in the proxy */
  sendOtp?: SendOtp | null;
}

/** The business's login, or null when it has none */
export async function authForTenant(tenantId: string, ctx: AuthContext): Promise<TenantAuth | null> {
  const tenant = hasRegistry() ? await getTenantById(tenantId) : null;
  if (tenant?.settings.auth === "tuli") {
    const auth = await betterAuthFor(tenantId, ctx.host, ctx.sendOtp ?? null);
    return auth ? asTenantAuth(auth, ctx.readHeaders) : null;
  }
  const keys = await authKeys(tenantId);
  if (!keys) return null;
  const key = `${keys.baseUrl} ${keys.secret}`;
  let auth = instances.get(key);
  if (!auth) instances.set(key, (auth = createNeonAuth({ baseUrl: keys.baseUrl, cookies: { secret: keys.secret } })));
  return fromNeon(auth);
}
