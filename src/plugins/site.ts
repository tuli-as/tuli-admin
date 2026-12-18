import type { BlockKind } from "@/lib/tenant/site-design";
import type { SiteLink } from "@/lib/tenant/types";
import type { PluginBlock, PluginTexts } from "./define-site";
import type { PluginId } from "./registry";
import about from "./about/site";
import blog from "./blog/site";
import booking from "./booking/site";
import campaigns from "./campaigns/site";
import club from "./club/site";
import courses from "./courses/site";
import giftCards from "./giftCards/site";
import instagram from "./instagram/site";
import newsletter from "./newsletter/site";
import shop from "./shop/site";
import treatments from "./treatments/site";

// Det pluginene legger til på nettsiden (src/plugins/<id>/site.ts, docs/plugins.md fase 2), samlet for
// src/lib/tenant/site-design.ts.

const SITES = [about, blog, booking, campaigns, club, courses, giftCards, instagram, newsletter, shop, treatments] as const;

type Site = (typeof SITES)[number];

/** Navnene på seksjonene pluginene har */
type BlocksOf<S> = S extends { blocks: infer B } ? keyof B & string : never;
export type PluginBlockType = BlocksOf<Site>;

const blocks = SITES.flatMap((s) =>
  "blocks" in s ? Object.entries(s.blocks as Record<string, PluginBlock>).map(([type, block]) => ({ type, block, module: s.id })) : [],
);

/** Seksjonene til pluginene, i rekkefølgen i listen over seksjoner man kan legge til */
export const PLUGIN_BLOCKS = Object.fromEntries(
  [...blocks]
    .sort((a, b) => a.block.order - b.block.order)
    .map(({ type, block, module }) => {
      // order og home er pluginens plass i listene, ikke en del av seksjonen
      const kind: Partial<PluginBlock> = { ...block };
      delete kind.order;
      delete kind.home;
      return [type, { ...(kind as Omit<PluginBlock, "order" | "home">), group: "funksjon", module } satisfies BlockKind];
    }),
) as Record<PluginBlockType, BlockKind>;

/** Seksjonene som kommer av seg selv på en ny forside, i rekkefølge */
export const HOME_ORDER = blocks
  .filter((b) => b.block.home !== undefined)
  .sort((a, b) => a.block.home! - b.block.home!)
  .map((b) => b.type as PluginBlockType);

type Link = SiteLink & { order: number };
const linksOf = (kind: "option" | "nav" | "footer"): Link[] =>
  SITES.flatMap((s) => ("links" in s && kind in s.links ? [(s.links as Record<string, Link>)[kind]] : []));

/** Sidene med tekster bedriften kan skrive selv, med pluginen de hører til */
export const PLUGIN_TEXTS: (PluginTexts & { module: PluginId })[] = SITES.flatMap((s) =>
  "texts" in s ? [{ ...(s.texts as PluginTexts), module: s.id, order: "links" in s && "nav" in s.links ? (s.links.nav as Link).order : 99 }] : [],
)
  // In the order of the menu: Behandlinger, Gavekort, Kundeklubb
  .sort((a, b) => a.order - b.order)
  .map(({ order: _, ...t }) => t);

/** Lenkene pluginene har, med plassen sin */
export const PLUGIN_LINKS = { option: linksOf("option"), nav: linksOf("nav"), footer: linksOf("footer") };
