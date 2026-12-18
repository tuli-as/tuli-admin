import { CLOSED_ADMIN } from "@/closed/admin";
import type { AdminMenuItem, FunctionCard, PluginAdmin, PluginGuide } from "./define-admin";
import type { Readiness, ReadyContext, ReadyItem } from "./ready";
import { PLUGIN_LABELS, PLUGINS, withNeighbours, type PluginId } from "./registry";
import pages from "./pages/admin";
import blog from "./blog/admin";
import shop from "./shop/admin";
import discountCodes from "./discountCodes/admin";
import giftCards from "./giftCards/admin";
import booking from "./booking/admin";
import treatments from "./treatments/admin";
import courses from "./courses/admin";
import club from "./club/admin";
import newsletter from "./newsletter/admin";
import campaigns from "./campaigns/admin";
import vatReport from "./vatReport/admin";

// Menypunktene til alle pluginene (src/plugins/<id>/admin.ts, docs/plugins.md fase 2), og plassholderne i menyen.

export type { AdminMenuItem, FunctionCard, PluginAdmin } from "./define-admin";


const ADMIN: PluginAdmin[] = [pages, blog, shop, discountCodes, giftCards, booking, treatments, courses, club, newsletter, campaigns, vatReport, ...CLOSED_ADMIN];

const adminOf = (id: PluginId): PluginAdmin | undefined => ADMIN.find((a) => a.id === id);
const menuOf = (id: PluginId): AdminMenuItem[] => adminOf(id)?.menu ?? [];

/** Kortet på Funksjoner, med bransjens ord for det som står på prislisten («Tjenester» for en frisør) */
export function pluginCard(id: PluginId, services?: string): FunctionCard | undefined {
  const admin = adminOf(id);
  if (!admin?.card) return undefined;
  return services && services !== "Behandlinger" && admin.namedCard ? admin.namedCard(admin.card, services) : admin.card;
}

/** Listen «Før kundene kan bruke den» for en plugin; tom når den ikke trenger mer enn å slås på */
export const pluginReady = (id: PluginId, r: Readiness, ctx: ReadyContext): ReadyItem[] => adminOf(id)?.ready?.(r, ctx) ?? [];

/** «Slik fungerer det» fra pluginen selv */
export const pluginGuide = (id: PluginId): PluginGuide | undefined => adminOf(id)?.guide;

/** Kortet for noe bedriften ber Tuli om: navnet, ikonet, siden i admin og det pluginen sier om det */
export interface AskCard {
  id: PluginId;
  label: string;
  icon: AdminMenuItem["icon"];
  href: string;
  text: string;
  tone: [bg: string, fg: string];
}

export function pluginAskCard(id: PluginId): AskCard | undefined {
  const admin = adminOf(id);
  return admin?.request && admin.menu[0] ? { id, label: PLUGIN_LABELS[id], icon: admin.menu[0].icon, href: admin.menu[0].href, ...admin.request } : undefined;
}

/** Kortene på Studio etter booking, for dem som har et: `studio` når den er på, `ask` når den kan bes om */
export const STUDIO_CARDS: readonly { ask: AskCard; studio: { text: string; fact: string } }[] = ADMIN.flatMap((a) => {
  const ask = pluginAskCard(a.id);
  return a.studio && ask ? [{ ask, studio: a.studio }] : [];
});

/** Et punkt i menyen, plassen til en plugin, eller plassen til plugins uten egen plass */
export type MenuEntry<I extends AdminMenuItem = AdminMenuItem> = (Omit<I, "children"> & { children?: MenuEntry<I>[] }) | { plugin: PluginId } | { rest: true };

const placedIn = (entries: readonly MenuEntry[]): PluginId[] =>
  entries.flatMap((e) => ("plugin" in e ? withNeighbours(e.plugin) : "children" in e && e.children ? placedIn(e.children) : []));

/** Plassholderne byttet ut med menypunktene til pluginene, og plugins uten egen plass der `rest` står */
export function withPluginItems<I extends AdminMenuItem>(entries: readonly MenuEntry<I>[], all: readonly MenuEntry<I>[] = entries): I[] {
  return entries.flatMap((e): I[] => {
    if ("plugin" in e) return withNeighbours(e.plugin).flatMap(menuOf) as I[];
    if ("rest" in e) {
      const placed = new Set(placedInAll(all));
      return PLUGINS.filter((p) => !placed.has(p.id)).flatMap((p) => menuOf(p.id)) as I[];
    }
    return [(e.children ? { ...e, children: withPluginItems(e.children, all) } : e) as I];
  });
}

const placedInAll = (all: readonly MenuEntry[]) => placedIn(all);
