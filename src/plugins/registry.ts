// Alle plugins i plattformen, og listene kjernen leser fra dem (docs/plugins.md, fase 1). Hver funksjon har én
// manifestfil (src/plugins/<id>/plugin.ts) som sier hva kjernen trenger å vite om den. Ren kode uten server og
// uten React: proxyen, klientkomponentene og skriptene bruker den.
//
// Rekkefølgen her er rekkefølgen i driftspanelet og i `npm run tenant` (som MODULE_LABELS før).
// Rekkefølgen i Funksjoner står i `selfServe` på hver plugin.

import { CLOSED_PLUGINS } from "@/closed/plugins";
import type { Area } from "@/lib/auth/roles";
import { ACCESS, type Access } from "./access";
import type { PluginManifest, PluginScope } from "./define";
import shop from "./shop/plugin";
import giftCards from "./giftCards/plugin";
import club from "./club/plugin";
import treatments from "./treatments/plugin";
import campaigns from "./campaigns/plugin";
import blog from "./blog/plugin";
import pages from "./pages/plugin";
import newsletter from "./newsletter/plugin";
import instagram from "./instagram/plugin";
import discountCodes from "./discountCodes/plugin";
import vatReport from "./vatReport/plugin";
import booking from "./booking/plugin";
import courses from "./courses/plugin";
import about from "./about/plugin";

export const PLUGINS = [shop, giftCards, club, treatments, campaigns, blog, pages, newsletter, instagram, discountCodes, vatReport, booking, ...CLOSED_PLUGINS, courses, about] as const;

type Plugin = (typeof PLUGINS)[number];

/** De samme, lest som manifester: for felt ingen eller bare noen få av dem har, som da ikke finnes i alle typene */
const MANIFESTS: readonly (PluginManifest & { id: PluginId })[] = PLUGINS;

/** Id-en til en plugin, som er nøkkelen i `tenants.modules` */
export type PluginId = Plugin["id"];

/** Plugins en bedrift slår av og på selv */
export type SelfServeId = Extract<Plugin, { selfServe: number }>["id"];

/** Plugins en bedrift ber Tuli om */
export type OnRequestId = Extract<Plugin, { onRequest: true }>["id"];

type RuleMap<K extends "follows" | "needs"> = { [P in Plugin as P extends Record<K, string> ? P["id"] : never]: P extends Record<K, infer T> ? T : never };

const has = <K extends string>(p: Plugin, key: K): p is Extract<Plugin, Record<K, unknown>> => key in p;

/** Navnet på hver plugin */
export const PLUGIN_LABELS = Object.fromEntries(PLUGINS.map((p) => [p.id, p.label])) as Record<PluginId, string>;

/** Det bedriften slår av og på selv, i rekkefølgen i Funksjoner */
export const SELF_SERVE_IDS: readonly SelfServeId[] = PLUGINS.filter((p) => has(p, "selfServe"))
  .sort((a, b) => (a as { selfServe: number }).selfServe - (b as { selfServe: number }).selfServe)
  .map((p) => p.id as SelfServeId);

/** Det bedriften ber Tuli om */
export const ON_REQUEST_IDS: readonly OnRequestId[] = MANIFESTS.filter((p) => p.onRequest).map((p) => p.id as OnRequestId);

/** Hvem som kan be om hver av dem (`offered` i manifestet); uten: alle */
export const REQUEST_OFFERED: Partial<Record<string, PluginManifest["offered"]>> = Object.fromEntries(MANIFESTS.filter((p) => p.onRequest).map((p) => [p.id, p.offered]));

/** Navnet i bestemt form, med liten bokstav («kassen») */
export const definiteName = (id: PluginId): string => MANIFESTS.find((p) => p.id === id)?.definite ?? PLUGIN_LABELS[id].toLowerCase();

/** På med mindre den er slått av (false) */
export const OPT_OUT_IDS: readonly PluginId[] = PLUGINS.filter((p) => has(p, "optOut")).map((p) => p.id);

/** Hva som følger med en plugin, og hva en plugin trenger */
export const PLUGIN_RULES = {
  follows: Object.fromEntries(PLUGINS.flatMap((p) => (has(p, "follows") ? [[p.id, p.follows]] : []))) as RuleMap<"follows">,
  needs: Object.fromEntries(PLUGINS.flatMap((p) => (has(p, "needs") ? [[p.id, p.needs]] : []))) as RuleMap<"needs">,
};

/** Adresse → pluginen den hører til */
export const PLUGIN_ROUTES: readonly [prefix: string, plugin: PluginId][] = PLUGINS.flatMap((p) => (has(p, "routes") ? p.routes.map((r) => [r, p.id] as [string, PluginId]) : []));

/**
 * Bare under pluginens egne adresser, og aldri admin: ellers kunne en plugin åpne andres sider når de er av
 * (sikkerhetsgjennomgangen 2026-12-16)
 */
export function ownOpenRoute(route: string, routes: readonly string[]): boolean {
  const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  return routes.some((own) => under(route, own)) && !under(route, "/admin");
}

/** Under en plugins adresser, men åpne også når den er av */
export const OPEN_ROUTES: readonly string[] = PLUGINS.flatMap((p) => (has(p, "openRoutes") ? p.openRoutes.filter((r) => ownOpenRoute(r, has(p, "routes") ? p.routes : [])) : []));

/** Området i admin hver plugin hører til */
export const PLUGIN_AREAS = Object.fromEntries(PLUGINS.flatMap((p) => (has(p, "area") ? [[p.id, p.area]] : []))) as Partial<Record<PluginId, Area>>;

/** Pluginen, med dem som har plassen sin i admin rett før og etter den (`place` i manifestet) */
export const withNeighbours = (id: PluginId): PluginId[] => [
  ...MANIFESTS.filter((p) => p.place && "before" in p.place && p.place.before === id).map((p) => p.id),
  id,
  ...MANIFESTS.filter((p) => p.place && "after" in p.place && p.place.after === id).map((p) => p.id),
];

/** Adressene i admin som aldri hentes på forhånd (src/components/admin/prefetch.ts) */
export const NO_PREFETCH: readonly string[] = MANIFESTS.flatMap((p) => (p.noPrefetch ? (p.routes ?? []).filter((r) => r.startsWith("/admin/")) : []));

/** Plugins med opplysninger om helse */
export const HEALTH_PLUGINS: readonly PluginId[] = MANIFESTS.filter((p) => p.health).map((p) => p.id);

/** Plugins som lagrer noe loven sier skal oppbevares, med navnet og hva det er */
export const RECORD_PLUGINS: readonly { id: PluginId; label: string; records: string }[] = MANIFESTS.flatMap((p) => (p.keepsRecords ? [{ id: p.id, label: p.label, records: p.keepsRecords }] : []));

/** Plugins med en side i admin om én time i booking: adressen, med nummeret på timen bak */
export const BOOKING_PAGES: readonly { id: PluginId; label: string; path: string }[] = MANIFESTS.flatMap((p) => (p.bookingPage ? [{ id: p.id, label: p.label, path: p.bookingPage }] : []));

/** Plugins som gir bedriften kunder (Kunder i menyen, på Oversikt og under Markedsføring) */
export const CUSTOMER_PLUGINS: readonly PluginId[] = PLUGINS.filter((p) => has(p, "customers")).map((p) => p.id);

/** Plugins som tar betalt (Betaling under Innstillinger) */
export const PAYMENT_PLUGINS: readonly PluginId[] = PLUGINS.filter((p) => has(p, "takesPayment")).map((p) => p.id);

/** Hva kundene betaler med kort for, i rekkefølgen i setningen på Admin → Betaling */
export const PAID_ONLINE: readonly [PluginId, string][] = PLUGINS.flatMap((p) => (has(p, "paidOnline") ? [{ id: p.id, ...p.paidOnline }] : []))
  .sort((a, b) => a.order - b.order)
  .map((p) => [p.id, p.text]);

/** Plugins med handlekurv i headeren på nettsiden */
export const CART_PLUGINS: readonly PluginId[] = PLUGINS.filter((p) => has(p, "cart")).map((p) => p.id);

/** Plugins som gir kunden noe under Min side (logg inn i headeren) */
export const ACCOUNT_PLUGINS: readonly PluginId[] = PLUGINS.filter((p) => has(p, "account")).map((p) => p.id);

/** Tabellene hver plugin eier i bedriftens database (fase 5), med navnene i databasen */
export const PLUGIN_TABLES = Object.fromEntries(PLUGINS.flatMap((p) => (has(p, "tables") ? [[p.id, p.tables]] : []))) as Partial<Record<PluginId, readonly string[]>>;

/** Plugins med egne migreringer i src/plugins/<id>/drizzle/ (fase 5) */
export const MIGRATING_PLUGINS: readonly PluginId[] = MANIFESTS.filter((p) => p.migrations).map((p) => p.id);

/** Tilgangene for AI-assistenter fra pluginene (fase 6) */
export type PluginScopeId = Extract<Plugin, { scopes: readonly PluginScope[] }>["scopes"][number]["id"];

/** Hver tilgang én gang, med pluginene som bruker den: nøkkelen kan få den når minst én av dem er på */
export const PLUGIN_SCOPES: readonly (PluginScope & { id: PluginScopeId; modules: readonly PluginId[] })[] = (() => {
  const all = PLUGINS.flatMap((p) => (has(p, "scopes") ? (p.scopes as readonly PluginScope[]).map((scope) => ({ scope, plugin: p.id })) : []));
  const ids = [...new Set(all.map((s) => s.scope.id))] as PluginScopeId[];
  return ids.map((id) => {
    const users = all.filter((s) => s.scope.id === id);
    return { ...users[0].scope, id, modules: users.map((s) => s.plugin) };
  });
})();

/** Plugins laget med SDK-en: hvem som har laget dem, og det de får tilgang til (fase 6). Tulis egne står ikke her. */
export const PLUGIN_ACCESS: Partial<Record<PluginId, { publisher: string; access: readonly Access[]; labels: readonly string[] }>> = Object.fromEntries(
  MANIFESTS.flatMap((p) => (p.sdk ? [[p.id, { publisher: p.publisher ?? "", access: p.access ?? [], labels: (p.access ?? []).map((a) => ACCESS[a].label) }]] : []))
);

/** Det pluginene laget med SDK-en lagrer om kundene og besøkende, til personvernerklæringen på nettsiden (Tulis egne står i siden) */
export const PLUGIN_PRIVACY = MANIFESTS.flatMap((p) => (p.sdk && p.privacy ? [{ id: p.id, label: p.label, text: p.privacy }] : []));

/** Pluginene til Tuli: de laget med SDK-en har sin egen veiledning og står ikke i dokumentasjonen på app.tuli.no/docs */
export type OwnSelfServeId = Exclude<SelfServeId, Extract<Plugin, { sdk: number }>["id"]>;
