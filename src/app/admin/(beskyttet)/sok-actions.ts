"use server";

import { getAdminAccess, requireAdmin } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import { PLUGIN_AREAS, PLUGINS } from "@/plugins/registry";
import { pluginSearch, type DataHit } from "@/plugins/server";

export type { DataHit } from "@/plugins/server";

/**
 * The search at the top of the admin (Ryan 2026-11-29): the business's own products, orders and gift
 * cards, a few of each (`search` in src/plugins/<id>/server.ts), and the customers by name or e-mail on the
 * customer page. Only for what is switched on, only in the business's own database, and nothing is kept
 * of what was searched for.
 */
export async function searchData(query: string): Promise<DataHit[]> {
  await requireAdmin();
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  // Only what the person's role opens (roles.ts): products, orders and gift cards are Salg, customers Kunder
  const areas = (await getAdminAccess())?.areas ?? [];
  const tenantModules = (await getTenant()).modules;
  const open = PLUGINS.filter((p) => tenantModules[p.id] && PLUGIN_AREAS[p.id] && areas.includes(PLUGIN_AREAS[p.id]!)).map((p) => p.id);
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const number = /^#?\d{1,9}$/.test(q) ? Number(q.replace("#", "")) : null;
  const hits = await pluginSearch(open, { like, number }).catch(() => [] as DataHit[]);

  return [
    ...hits,
    // The customers are many places (accounts, the club, orders): the customer page searches them all
    ...(areas.includes("kunder") ? [{ group: "Kunder", label: `Søk etter «${q}» i kundene`, href: `/admin/kunder?q=${encodeURIComponent(q)}` }] : []),
  ];
}
