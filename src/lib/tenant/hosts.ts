import { PLATFORM } from "@/closed/platform";
import { RESERVED_SLUGS, slugProblem } from "./slug";

// Which hostnames are Tuli's own: the sign-up at app.tuli.no, and each business's
// <slug>.tuli.no. A business's own domains are in the register (tenants.domains). Pure code,
// used by the proxy (src/proxy.ts) and src/lib/tenant/registry.ts.

export const SITE_ROOT = PLATFORM.domain;

/** The platform's own address, where businesses sign up and people log in with Google */
export const APP_HOST = `app.${SITE_ROOT}`;

/** A business's test address on Vercel, or null when the platform has none */
export const testHostFor = (id: string) => (PLATFORM.testHost ? `${id}-${PLATFORM.testHost}` : null);

/** «linde-plattform-test.vercel.app» → «linde» */
export function testHostTenant(host: string): string | null {
  if (!PLATFORM.testHost || !host.endsWith(`-${PLATFORM.testHost}`)) return null;
  const id = host.slice(0, -PLATFORM.testHost.length - 1);
  return /^[a-z0-9-]+$/.test(id) ? id : null;
}

/** The addresses over https that are the platform's own */
export const APP_HTTPS_HOSTS: readonly string[] = [APP_HOST, testHostFor("app")].filter((h) => h !== null);

/** Where businesses sign up. The test addresses let it run before tuli.no's DNS is moved. */
const APP_HOSTS = new Set([...APP_HTTPS_HOSTS, "app.localhost"]);

export const isAppHost = (host: string) => APP_HOSTS.has(host);

/** «linde.tuli.no» → «linde»; null for anything else, and for reserved names */
export function tuliSubdomain(host: string): string | null {
  if (!host.endsWith(`.${SITE_ROOT}`)) return null;
  const slug = host.slice(0, -SITE_ROOT.length - 1);
  return RESERVED_SLUGS.has(slug) || slugProblem(slug) ? null : slug;
}

export const subdomainHost = (slug: string) => `${slug}.${SITE_ROOT}`;
