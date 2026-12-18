// Which module each address belongs to. Used by src/proxy.ts (a page or API route of a module
// that is off answers 404, an admin page sends you back to the overview) and by the menus, so a
// business only sees what it has switched on. No server code here: the proxy and client
// components import it.

import { OPEN_ROUTES, OPT_OUT_IDS, PLUGIN_ROUTES } from "@/plugins/registry";
import type { TenantModules } from "./types";

type Module = keyof TenantModules;

/**
 * Address prefix → the module it needs, from the plugins' manifests (`routes`). Every prefix that matches
 * counts, so /kampanjer/behandlinger needs both campaigns and treatments. Addresses not listed are always on
 * (front page, contact, privacy, terms, /konto, /admin overview, customers, statistics, access, login, the
 * confirmation page and the webhooks).
 */
const ROUTE_MODULES = PLUGIN_ROUTES;

/** Modules that are on unless they are switched off (false): what every business has had from the start (`optOut`) */
const OPT_OUT: readonly Module[] = OPT_OUT_IDS;

/** Whether a module is on for these modules, with the ones that are on unless switched off */
export const moduleOn = (modules: TenantModules, module: Module) => (OPT_OUT.includes(module) ? modules[module] !== false : Boolean(modules[module]));

/** Under a module's prefix, but open even when it is off (`openRoutes`: unsubscribing always works) */
const ALWAYS_ON = OPEN_ROUTES;

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** The modules an address needs (empty = always on) */
export function modulesForPath(pathname: string): Module[] {
  if (ALWAYS_ON.some((prefix) => under(pathname, prefix))) return [];
  return [...new Set(ROUTE_MODULES.filter(([prefix]) => under(pathname, prefix)).map(([, module]) => module))];
}

/** Whether a business with these modules may open the address */
export function isPathEnabled(pathname: string, modules: TenantModules): boolean {
  return modulesForPath(pathname).every((module) => moduleOn(modules, module));
}
