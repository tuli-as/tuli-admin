import "server-only";
import { CLOSED_SERVER } from "@/closed/server";
import type { Attention } from "@/components/admin/page-kit";
import type { TenantModules, TenantSettings } from "@/lib/tenant/types";
import type { Varsel } from "@/lib/varsler/types";
import type { DataHit, PluginServer, SalesCard, StartStep, WaitingCard } from "./define-server";
import { PLUGINS, type PluginId } from "./registry";
import shop from "./shop/server";
import giftCards from "./giftCards/server";
import booking from "./booking/server";
import courses from "./courses/server";

// Det pluginene legger til i adminpanelet fra databasen (src/plugins/<id>/server.ts, docs/plugins.md fase 2):
// «Kom i gang», Oversikt, varslene og datasøket. Bare på serveren.

export type { DataHit, PluginServer, SalesCard, StartStep, WaitingCard } from "./define-server";

const SERVER: PluginServer[] = [shop, giftCards, booking, courses, ...CLOSED_SERVER];

/** Pluginene som er på, i rekkefølgen i registeret */
const on = (modules: TenantModules) => PLUGINS.flatMap((p) => (modules[p.id] ? SERVER.filter((s) => s.id === p.id) : []));

/** Stegene pluginene som er på, legger til i «Kom i gang» */
export async function pluginStartSteps(modules: TenantModules, settings: TenantSettings): Promise<StartStep[]> {
  const parts = await Promise.all(
    on(modules).flatMap((s) => (s.start ? [s.start] : [])).map(async (start) => start.steps(start.count ? await start.count() : 0, settings))
  );
  return parts.flat();
}

/** «Trenger deg nå» på Oversikt, fra pluginene som er på */
export async function pluginAttention(modules: TenantModules): Promise<Attention[]> {
  const parts = await Promise.all(on(modules).flatMap((s) => (s.home?.attention ? [s.home.attention()] : [])));
  return parts.flat();
}

const first = <T extends { order: number }>(list: (T | undefined)[]) => list.filter((x): x is T => Boolean(x)).sort((a, b) => a.order - b.order)[0];

/** Det fjerde kortet på Oversikt, fra den første pluginen som har et (null uten) */
export async function pluginWaiting(modules: TenantModules): Promise<WaitingCard | null> {
  const w = first(on(modules).map((s) => s.home?.waiting));
  return w ? w.card(await w.count()) : null;
}

/** Kortet med dagens salg, med navnet på det som selges (null når ingenting selges på nett) */
export function pluginOrdersToday(modules: TenantModules): { label: string; href: string } | null {
  const o = first(on(modules).map((s) => s.home?.ordersToday));
  return o ? { label: o.label, href: o.href } : null;
}

/** Navnene på det pluginene som er på, har på Admin → Salg */
export const pluginSalesNames = (modules: TenantModules): string[] => on(modules).flatMap((s) => (s.salesPage ? [s.salesPage.name] : []));

/** Kortene pluginene som er på, har på Admin → Salg */
export async function pluginSalesCards(modules: TenantModules): Promise<SalesCard[]> {
  const parts = await Promise.all(on(modules).flatMap((s) => (s.salesPage ? [s.salesPage.cards()] : [])));
  return parts.flat();
}

/** Varslene i admin fra pluginene som er på, i rekkefølgen i registeret */
export async function pluginVarsler(modules: TenantModules, since: Date): Promise<Varsel[]> {
  const parts = await Promise.all(on(modules).flatMap((s) => (s.varsler ? [s.varsler(since)] : [])));
  return parts.flat();
}

/** Treffene i bedriftens egne data fra pluginene som er på og som rollen åpner */
export async function pluginSearch(ids: PluginId[], q: { like: string; number: number | null }): Promise<DataHit[]> {
  const parts = await Promise.all(SERVER.filter((s) => ids.includes(s.id) && s.search).sort((a, b) => order(a.id) - order(b.id)).map((s) => s.search!(q)));
  return parts.flat();
}

const order = (id: PluginId) => PLUGINS.findIndex((p) => p.id === id);
