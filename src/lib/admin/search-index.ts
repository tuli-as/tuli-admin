import { SUBSCRIPTION } from "@/closed/subscription";
import { isPathEnabled } from "@/lib/tenant/modules";
import type { TenantModules } from "@/lib/tenant/types";
import { PLUGINS, withNeighbours, type PluginId } from "@/plugins/registry";

const searchOf = (id: PluginId): SearchItem[] => {
  const p = PLUGINS.find((x) => x.id === id);
  return p && "search" in p ? [...p.search] : [];
};

/** The placeholders replaced by the plugins' pages, and the pages of plugins without a place at the end */
function withPluginPages(layout: (SearchItem | { plugin: PluginId })[]): SearchItem[] {
  const placed = new Set(layout.flatMap((x) => ("plugin" in x ? withNeighbours(x.plugin) : [])));
  const rest = PLUGINS.filter((p) => !placed.has(p.id)).flatMap((p) => searchOf(p.id));
  return [...layout.flatMap((x) => ("plugin" in x ? withNeighbours(x.plugin).flatMap(searchOf) : [x])), ...rest];
}

// What the search at the top of the admin finds without asking the database (Ryan 2026-11-29): the
// pages and the settings, with the words people use for them («logo», «åpningstider», «passord»), so
// the right page comes up also when its name is not what they type. The data (products, orders, gift
// cards, customers) is searched on the server (sok-actions.ts). Pure code: the client filters it.

export interface SearchItem {
  label: string;
  href: string;
  /** «Sider», «Innstillinger», «Funksjoner», «Guider» */
  group: string;
  /** Under the label */
  hint?: string;
  /** Other words it is found by */
  words?: string;
}

// The pages of each plugin (`search` in src/plugins/<id>/plugin.ts) stand where its placeholder is, so the order is
// the same as before (docs/plugins.md, fase 2). A plugin with pages and no place here comes at the end.
const LAYOUT: (SearchItem | { plugin: PluginId })[] = [
  { label: "Hjem", href: "/admin", group: "Sider", words: "forside oversikt kalender dashboard i dag" },
  { label: "Oversikt", href: "/admin/funksjoner", group: "Sider", hint: "Mål og guider", words: "funksjoner guider bransje" },
  { label: "Alle funksjoner", href: "/admin/funksjoner/alle", group: "Sider", hint: "Slå funksjoner av og på", words: "moduler slå på av" },
  { label: "Nettside", href: "/admin/nettside", group: "Sider", hint: "Redigereren, utkast og endringer", words: "hjemmeside website" },
  { label: "Rediger nettsiden", href: "/admin/nettside/rediger", group: "Sider", words: "redigerer bygger tekst bilder seksjoner forside" },
  { label: "Stil på nettsiden", href: "/admin/nettside/rediger#utseende", group: "Innstillinger", hint: "Farge, skrift og knapper", words: "farge farger font skrift utseende tema" },
  { label: "Menyen på nettsiden", href: "/admin/nettside/rediger?panel=header", group: "Innstillinger", words: "meny header navigasjon lenker" },
  { label: "Footeren", href: "/admin/nettside/rediger?panel=footer", group: "Innstillinger", words: "bunn sosiale medier instagram facebook" },
  { label: "Innstillinger for nettsiden", href: "/admin/nettside/innstillinger", group: "Innstillinger", hint: "Sidene og funksjonene på nettsiden", words: "om oss sider sidekart" },
  { plugin: "pages" },
  { plugin: "blog" },
  { label: "Salg", href: "/admin/butikk", group: "Sider", words: "butikk nettbutikk" },
  { plugin: "shop" },
  { plugin: "discountCodes" },
  { plugin: "giftCards" },
  { plugin: "booking" },
  { plugin: "treatments" },
  { plugin: "courses" },
  { label: "Markedsføring", href: "/admin/markedsforing", group: "Sider" },
  { label: "Kunder", href: "/admin/kunder", group: "Sider", words: "medlemmer kundeliste" },
  { plugin: "club" },
  { plugin: "newsletter" },
  { plugin: "campaigns" },
  { label: "Statistikk", href: "/admin/statistikk", group: "Sider", words: "tall besøk omsetning" },
  { plugin: "vatReport" },
  { label: "Innstillinger", href: "/admin/innstillinger", group: "Innstillinger" },
  { label: "Bedriften min", href: "/admin/bedriften", group: "Innstillinger", hint: "Navn, kontakt, logo og ikon", words: "logo favicon ikon telefon e-post epost adresse åpningstider navn organisasjonsnummer orgnr org.nr" },
  { label: "Betaling", href: "/admin/betaling", group: "Innstillinger", words: "stripe kort betaling klarna apple pay" },
  { label: "Tilganger", href: "/admin/tilganger", group: "Innstillinger", words: "invitere utvikler designer ansatte admin passord" },
  ...(SUBSCRIPTION?.search ?? []),
  { label: "Min konto", href: "/admin/konto", group: "Innstillinger", words: "profil logg ut navn" },
];

const PAGES: SearchItem[] = withPluginPages(LAYOUT);

/** The name of an admin page, for the open documentation (src/lib/docs/content.ts) */
export const pageLabel = (href: string) => PAGES.find((p) => p.href === href)?.label ?? PAGES.find((p) => href.startsWith(p.href) && p.href !== "/admin")?.label;

/** The pages this business has (a function that is off takes its pages with it) */
export function searchPages(modules: TenantModules): SearchItem[] {
  return PAGES.filter((p) => isPathEnabled(p.href.split(/[?#]/)[0], modules));
}

/** Lower case and without accents (å counts as a, as when it is typed without), for matching what is typed */
export const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** The items that match every word typed, the best first: the name starting with it, then the name having it */
export function matchItems(items: SearchItem[], query: string, limit = 8): SearchItem[] {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  return items
    .map((item) => {
      const label = fold(item.label);
      const all = `${label} ${fold(item.hint ?? "")} ${fold(item.words ?? "")} ${fold(item.group)}`;
      if (!words.every((w) => all.includes(w))) return null;
      const score = label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2;
      return { item, score };
    })
    .filter((x): x is { item: SearchItem; score: number } => x !== null)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((x) => x.item);
}
