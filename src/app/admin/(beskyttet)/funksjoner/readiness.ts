import type { SELF_SERVE_MODULES } from "@/lib/tenant/industry";
import type { TenantModules } from "@/lib/tenant/types";
import { pluginReady } from "@/plugins/admin";
import type { Readiness, ReadyItem } from "@/plugins/ready";

// What must be in place before the customers can use a function (Ryan 2026-11-28): a switch alone does
// not make a shop. Each plugin makes its list (`ready` in src/plugins/<id>/admin.ts, helpers in
// src/plugins/ready.ts) from the business's own data (readiness-data.ts).

type SelfServe = (typeof SELF_SERVE_MODULES)[number];

export type { Readiness, ReadyItem } from "@/plugins/ready";

/** The list for a function; empty when it needs nothing more than being switched on (`ready` in the plugin) */
export function readyItems(id: SelfServe, r: Readiness, modules: TenantModules, services = "Behandlinger"): ReadyItem[] {
  return pluginReady(id, r, { modules, services });
}

/** Ready when every item that is needed is done */
export const isReady = (items: ReadyItem[]) => items.every((x) => x.done || x.optional);

/** How much of what a function needs is in place: «2 av 4 klart» */
export function progress(items: ReadyItem[]) {
  const needed = items.filter((x) => !x.optional);
  return { done: needed.filter((x) => x.done).length, of: needed.length, ready: isReady(items) };
}

