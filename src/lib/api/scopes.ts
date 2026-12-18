import type { Area } from "@/lib/auth/roles";
import { tradeOf } from "@/lib/tenant/trades";
import type { TenantModules } from "@/lib/tenant/types";
import type { PluginScope } from "@/plugins/define";
import { HEALTH_PLUGINS, PLUGIN_SCOPES, type PluginScopeId } from "@/plugins/registry";

// What a key for an AI assistant (MCP), and later the business's own website (API), may do (docs/mcp.md,
// Ryan 2026-12-08). Each permission belongs to an area of the admin (src/lib/auth/roles.ts), so a key
// never opens more than the person who made it, and to the functions it needs. Never the journal, the
// till, payments, settings or access: there is no permission for them. Pure code, no server.

// A function's permissions are in its manifest (`scopes` in src/plugins/<id>/plugin.ts, docs/plugins.md phase 6);
// here are only the ones that belong to no function.

const CORE_SCOPES = [{ id: "kunder:les", area: "kunder", label: "Slå opp en kunde på e-post eller telefon", order: 4, notInHealth: true, modules: [] }] as const satisfies readonly (PluginScope & { modules: readonly (keyof TenantModules)[] })[];

export type Scope = PluginScopeId | (typeof CORE_SCOPES)[number]["id"];

export const SCOPES: readonly (PluginScope & { id: Scope; modules: readonly (keyof TenantModules)[] })[] = [...PLUGIN_SCOPES, ...CORE_SCOPES].sort((a, b) => a.order - b.order);

export const SCOPE_IDS = SCOPES.map((s) => s.id);
export const isScope = (x: unknown): x is Scope => typeof x === "string" && (SCOPE_IDS as string[]).includes(x);

/**
 * A clinic in the Helse group, or any business with a function that has health information (the journal): a name next to a service and a time can
 * be health information there (Ryan 2026-12-08: «Ingen navn hos helse»). Names of customers are then left
 * out of what an assistant sees, and looking up customers is not offered.
 */
export function isHealthBusiness(tenant: { settings: { trade?: string; industry?: string }; modules: TenantModules }): boolean {
  if (HEALTH_PLUGINS.some((id) => tenant.modules[id])) return true;
  if (tenant.settings.industry === "klinikk") return true;
  return tradeOf(tenant.settings.trade ?? "")?.group === "Helse";
}

export interface ScopeContext {
  /** The areas the key's maker has now */
  areas: readonly Area[];
  modules: TenantModules;
  health: boolean;
}

const on = (modules: TenantModules, needed: readonly (keyof TenantModules)[]) => !needed.length || needed.some((m) => modules[m]);

/** The permissions a person can give a new key here: within their own areas and the functions that are on */
export function grantableScopes(ctx: ScopeContext): Scope[] {
  return SCOPES.filter((s) => ctx.areas.includes(s.area) && on(ctx.modules, s.modules) && !(s.notInHealth && ctx.health)).map((s) => s.id);
}

/** What a key may do right now: what it was given, less what its maker or the business no longer has */
export function effectiveScopes(given: readonly string[], ctx: ScopeContext): Scope[] {
  const allowed = new Set(grantableScopes(ctx));
  return given.filter((s): s is Scope => isScope(s) && allowed.has(s));
}

/** A tool or operation: the permission it needs, the functions it needs (one of), and whether health businesses get it */
export interface Gated {
  /** null = every key (what the business is, and what the key may do) */
  scope: Scope | null;
  modules?: readonly (keyof TenantModules)[];
  notInHealth?: boolean;
}

/** The operations a key can use here: its permission, a function that is on, and not health-only exclusions */
export function availableFor<T extends Gated>(ops: readonly T[], scopes: readonly Scope[], ctx: Pick<ScopeContext, "modules" | "health">): T[] {
  return ops.filter((op) => (op.scope === null || scopes.includes(op.scope)) && on(ctx.modules, op.modules ?? []) && !(op.notInHealth && ctx.health));
}
