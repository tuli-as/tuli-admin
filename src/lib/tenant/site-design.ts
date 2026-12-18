import { isPathEnabled } from "./modules";
import { safeHref } from "./rich-text";
import { darken, readableOn } from "./brand-style";
import type { TenantSettings, BlockType, CoreBlockType, SiteBlock, SiteContent, SiteElement, SiteLink, SitePage, Surface, TenantModules } from "./types";
import { HOME_ORDER, PLUGIN_BLOCKS, PLUGIN_LINKS } from "@/plugins/site";

// The parts of the standard template the owner shapes in the editor (Ryan 2026-11-22): the menu and its
// button, the hero's buttons, the order of the home page's sections, and the look of buttons, cards and
// headings. Pure code, shared by the site and the editor.

/**
 * The pages a button or a menu item can go to: the site's own, those of the functions that are on, and
 * the owner's own pages (Mine sider, and the text pages from before)
 */
export function linkOptions(modules: TenantModules, ownPages: { slug: string; title: string }[] = []): SiteLink[] {
  return [
    ...ordered([...CORE_LINKS.option, ...PLUGIN_LINKS.option]),
    ...(modules.pages ? ownPages.filter((p) => p.slug !== "om-oss").map((p) => ({ label: p.title, href: `/${p.slug}` })) : []),
  ].filter((l, i, all) => isPathEnabled(l.href, modules) && all.findIndex((x) => x.href === l.href) === i);
}

/** The template's own links; the functions' come from their plugins (`links` in src/plugins/<id>/site.ts) */
const CORE_LINKS = {
  option: [
    { label: "Forsiden", href: "/", order: 1 },
    { label: "Kontakt", href: "/kontakt", order: 3 },
  ],
  footer: [{ href: "/kontakt", label: "Kontakt oss", order: 3 }],
};

/** The links sorted by `order`, without it */
const ordered = (links: (SiteLink & { order: number })[]): SiteLink[] =>
  [...links].sort((a, b) => a.order - b.order).map((link) => {
    const { label, href, ...rest } = link;
    delete (rest as { order?: number }).order;
    return { ...rest, label, href };
  });

/** The menu when the owner has not made one: the functions' pages, as before */
export const DEFAULT_NAV: SiteLink[] = ordered([...PLUGIN_LINKS.nav]);

/** Only links to pages that exist and are on (a function switched off takes its links with it) */
/** Links that work now: pages on the site whose function is on, and other addresses (https, e-mail, phone) */
/**
 * The hero as elements (Ryan 2026-11-24): its title (a heading 1), its text and its buttons first, then
 * what was added, so all of it can be moved and deleted like in a section. A hero from before is turned
 * into them as it is drawn, the same way in the builder, with fixed ids so the two agree; it is stored so
 * (`ordered`) the first time it is saved from the builder.
 */
export function heroAsElements(
  hero: NonNullable<SiteContent["hero"]>,
  d: { brandName: string; tagline?: string; bookingUrl?: string; modules: TenantModules }
): SiteElement[] {
  if (hero.ordered) return hero.elements ?? [];
  const title = hero.title || d.brandName;
  const text = hero.text || d.tagline || "";
  // The owner's buttons (up to two), or the default ones from the functions that are on
  const buttons: SiteLink[] = hero.buttons
    ? liveLinks(hero.buttons, d.modules).slice(0, 2)
    : [
        ...(d.modules.booking && d.bookingUrl ? [{ label: "Bestill time", href: d.bookingUrl }] : []),
        ...(d.modules.shop ? [{ label: "Se nettbutikken", href: "/produkter" }] : []),
        { label: "Kontakt oss", href: "/kontakt" },
      ];
  return [
    { id: "hero-tittel", kind: "tekst", text: title, look: { ...hero.looks?.title, tag: "h1" } },
    ...(text ? [{ id: "hero-tekst", kind: "tekst" as const, text, look: hero.looks?.text }] : []),
    ...buttons.map((b, i) => ({
      id: `hero-knapp-${i}`,
      kind: "knapp" as const,
      label: b.label,
      href: b.href,
      variant: (b.variant ?? (i === 0 ? "fylt" : "kant")) === "kant" ? ("kant" as const) : undefined,
      look: b.look,
    })),
    ...(hero.elements ?? []),
  ];
}

/** The footer's «Snarveier» when the owner has chosen none; only those for what is switched on show */
export const DEFAULT_FOOTER_LINKS: SiteLink[] = ordered([...CORE_LINKS.footer, ...PLUGIN_LINKS.footer]);

/** The social media the footer can link to (Ryan 2026-11-24), and the addresses each must be on */
export const SOCIAL = [
  { key: "instagram", label: "Instagram", hosts: ["instagram.com"] },
  { key: "facebook", label: "Facebook", hosts: ["facebook.com"] },
  { key: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
  { key: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { key: "x", label: "X (Twitter)", hosts: ["x.com", "twitter.com"] },
] as const;
export type SocialKey = (typeof SOCIAL)[number]["key"];

/**
 * The button at the top right: the owner's (or none), or «Bestill time» when booking is on. Used by both
 * headers (components/layout/Header.tsx and components/sites/luftig).
 */
export function headerCta(nav: TenantSettings["nav"], modules: TenantModules, bookingUrl: string): SiteLink | null {
  if (nav?.cta !== undefined) {
    if (!nav.cta?.show) return null;
    // «Bestill time» in the builder is /bestill, also while the booking is hidden from the visitors (hiddenOnSite)
    // and they book somewhere else (settings.bookingUrl): then it goes there, and to /bestill once that is open
    const href = nav.cta.href === "/bestill" && !isPathEnabled("/bestill", modules) && bookingUrl ? bookingUrl : nav.cta.href;
    const [link] = liveLinks([{ label: nav.cta.label, href }], modules);
    return link ? { label: link.label, href: link.href } : null;
  }
  return modules.treatments && bookingUrl ? { label: "Bestill time", href: bookingUrl } : null;
}

export const liveLinks = (links: SiteLink[], modules: TenantModules) =>
  links.filter((l) => l.label.trim() && (l.href.startsWith("/") ? !l.href.startsWith("//") && isPathEnabled(l.href, modules) : safeHref(l.href) !== null));

export type SectionId = NonNullable<SiteContent["sections"]>[number]["id"];

// The sections of the home page (Ryan 2026-11-22). Three kinds:
//  - content the owner writes and can add as many of as they like;
//  - the site's own parts (Om oss, Finn oss, shortcuts), one of each;
//  - sections that belong to a function and show its own data (products, treatments, articles …). They
//    can be added when the function is on, are added by themselves when it is switched on, and are left
//    out (not deleted) while it is off, so the website always follows what the business has.
export interface BlockKind {
  label: string;
  /** In the list of sections to add */
  text: string;
  group: "innhold" | "nettsiden" | "funksjon";
  /** The function it shows; the section is only on the site while the function is on */
  module?: keyof TenantModules;
  /** Also needed (campaigns are on treatments) */
  alsoModule?: keyof TenantModules;
  /** Only one on the page */
  single?: true;
  /** Where the function's data is edited */
  admin?: { href: string; label: string };
  /** Which fields the owner fills in */
  fields: ("title" | "text" | "image" | "button" | "items" | "images")[];
  /** What an item is called (for the lists) */
  item?: { title: string; text: string; add: string };
  /** What the function's page is called in the menu, and where it is */
  page?: SiteLink;
}

/** The sections of the template itself; the functions' sections come from their plugins (src/plugins/<id>/site.ts) */
const CORE_BLOCKS: Record<CoreBlockType, BlockKind> = {
  "tekst-bilde": { label: "Bilde og tekst", text: "Et bilde med overskrift og tekst ved siden av.", group: "innhold", fields: ["title", "text", "image", "button"] },
  tekst: { label: "Tekst", text: "En overskrift og noen avsnitt.", group: "innhold", fields: ["title", "text", "button"] },
  punkter: { label: "Punkter", text: "Tre til seks korte punkter, for eksempel hva dere tilbyr.", group: "innhold", fields: ["title", "items"], item: { title: "Overskrift", text: "Tekst", add: "Legg til punkt" } },
  galleri: { label: "Bildegalleri", text: "Opptil 16 bilder i et rutenett, eller i en rad man blar i.", group: "innhold", fields: ["title", "images"] },
  omtaler: { label: "Omtaler", text: "Hva kundene sier, med navn, og stjerner hvis dere vil.", group: "innhold", fields: ["title", "items", "button"], item: { title: "Hvem sa det", text: "Hva de sa", add: "Legg til omtale" } },
  faq: { label: "Spørsmål og svar", text: "Det kundene lurer på, som kan åpnes og lukkes.", group: "innhold", fields: ["title", "items"], item: { title: "Spørsmål", text: "Svar", add: "Legg til spørsmål" } },
  kolonner: { label: "Kolonner", text: "Del seksjonen i to, tre eller fire: tekst, bilder og kort side om side.", group: "innhold", fields: ["title", "text"] },
  cta: { label: "Oppfordring", text: "Et farget felt med overskrift og en knapp.", group: "innhold", fields: ["title", "text", "button"] },
  sitat: { label: "Sitat", text: "Et stort sitat, med noen avsnitt under, for eksempel filosofien deres.", group: "innhold", fields: ["title", "text"] },
  "om-oss": { label: "Om oss", text: "Teksten fra Om oss, med lenke til siden.", group: "nettsiden", single: true, fields: [] },
  kontakt: { label: "Finn oss", text: "Adresse, telefon, e-post og åpningstider.", group: "nettsiden", single: true, fields: ["title", "button"] },
  snarveier: { label: "Snarveier", text: "Ett kort til hver funksjon som er på.", group: "nettsiden", single: true, fields: [] },

};

/** All sections: the template's, then the functions' in their order in the list of sections to add (`order`) */
export const BLOCKS = { ...CORE_BLOCKS, ...PLUGIN_BLOCKS } as Record<BlockType, BlockKind>;

export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[];

/** Whether the business has what the section shows */
export const blockAvailable = (type: BlockType, modules: TenantModules) => {
  const kind = BLOCKS[type];
  return (!kind.module || Boolean(modules[kind.module])) && (!kind.alsoModule || Boolean(modules[kind.alsoModule]));
};

/**
 * The sections that follow the functions, in the order they come on a new home page (`home` on the plugins'
 * sections). «nyhetsbrev» too since 2026-11-28 (simulering): without it a shop with the newsletter had no
 * sign-up on its site.
 */
const FUNCTION_ORDER = HOME_ORDER;

/** The section and the menu link of a function, added when it is switched on */
export const blockOfModule = (module: string): BlockType | undefined => FUNCTION_ORDER.find((type) => BLOCKS[type].module === module);

/** A home page nobody has arranged: Om oss, one section per function that is on, and Finn oss */
export function defaultBlocks(modules: TenantModules, saved?: SiteContent["sections"]): SiteBlock[] {
  const blocks: SiteBlock[] = [
    { id: "om-oss", type: "om-oss", on: true },
    ...FUNCTION_ORDER.filter((type) => blockAvailable(type, modules)).map((type) => ({ id: type, type, on: true })),
    { id: "kontakt", type: "kontakt", on: true },
  ];
  // An old choice of the three fixed sections: what was switched off stays off
  for (const s of saved ?? []) {
    const block = blocks.find((b) => b.type === s.id);
    if (block && !s.on) block.on = false;
  }
  return blocks;
}

/** The sections of the home page as saved, or the default ones */
export const blocksOf = (content: SiteContent | undefined, modules: TenantModules): SiteBlock[] => content?.blocks ?? defaultBlocks(modules, content?.sections);

/** With the section of a function that was just switched on, before Finn oss; unchanged if it is there */
export function withFunctionBlock(blocks: SiteBlock[], type: BlockType): SiteBlock[] {
  if (blocks.some((b) => b.type === type)) return blocks;
  const at = blocks.findIndex((b) => b.type === "kontakt");
  const next = [...blocks];
  next.splice(at === -1 ? next.length : at, 0, { id: type, type, on: true });
  return next;
}

export const HERO_HEIGHTS = { hel: "min-h-[88svh]", stor: "min-h-[72svh]", middels: "min-h-[56svh]", liten: "min-h-[40svh]" } as const;

// «Mine sider» (Ryan 2026-11-22): pages the owner makes in the website builder, from a template, with
// the same sections as the home page. Stored with the website (content.pages), so they have a draft and
// are published with it. «om-oss» takes the place of the template's own Om oss page.

/** Addresses the site uses itself, so a page cannot have them (om-oss is allowed: it replaces Om oss) */
export const RESERVED_PAGE_SLUGS = new Set([
  "admin", "api", "sites", "konto", "handlekurv", "kasse", "bekreftelse", "produkter", "kategorier", "merker", "frakt-og-retur",
  "behandlinger", "bestill", "gavekort", "kundeklubb", "kampanjer", "blogg", "nyhetsbrev", "kontakt", "personvern",
  "salgsbetingelser", "skjema", "garden", "sok", "logg-inn",
]);

/** «Priser og åpningstider» → «priser-og-apningstider» */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

/** A free address for a page, from its title */
export function freePageSlug(title: string, taken: string[]): string {
  const base = slugify(title) || "side";
  const ok = (slug: string) => !taken.includes(slug) && (slug === "om-oss" || !RESERVED_PAGE_SLUGS.has(slug));
  if (ok(base)) return base;
  for (let n = 2; n < 100; n++) if (ok(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${taken.length + 1}`;
}

export interface PageTemplate {
  id: string;
  label: string;
  text: string;
  title: string;
  blocks: Omit<SiteBlock, "id">[];
}

/** What a new page starts with. The texts say what to write; the owner replaces them. */
export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: "om-oss",
    label: "Om oss",
    text: "Historien deres, hva dere står for, og en invitasjon til å ta kontakt.",
    title: "Om oss",
    blocks: [
      { type: "tekst-bilde", on: true, title: "Historien vår", text: "Fortell hvordan dere startet, og hva dere brenner for.\n\nSkriv gjerne litt om hvem som jobber her." },
      { type: "punkter", on: true, title: "Det vi står for", items: [{ title: "Det første", text: "Skriv hva dette betyr for kundene." }, { title: "Det andre", text: "Skriv hva dette betyr for kundene." }, { title: "Det tredje", text: "Skriv hva dette betyr for kundene." }] },
      { type: "cta", on: true, title: "Velkommen innom", text: "Vi tar gjerne en prat.", button: { label: "Kontakt oss", href: "/kontakt" } },
    ],
  },
  {
    id: "priser",
    label: "Priser",
    text: "Tjenestene og prisene, og svar på det kundene lurer på.",
    title: "Priser",
    blocks: [
      { type: "tekst", on: true, title: "", text: "Skriv en kort innledning, for eksempel om prisene er med mva." },
      { type: "punkter", on: true, title: "", items: [{ title: "Tjeneste", text: "Pris, og hva som er med." }, { title: "Tjeneste", text: "Pris, og hva som er med." }, { title: "Tjeneste", text: "Pris, og hva som er med." }] },
      { type: "faq", on: true, title: "Godt å vite", items: [{ title: "Et spørsmål om prisene", text: "Svaret." }] },
    ],
  },
  {
    id: "faq",
    label: "Spørsmål og svar",
    text: "Det kundene ofte lurer på, med svar som kan åpnes.",
    title: "Spørsmål og svar",
    blocks: [
      { type: "faq", on: true, title: "", items: [{ title: "Et spørsmål kundene ofte stiller", text: "Svaret." }, { title: "Et annet spørsmål", text: "Svaret." }, { title: "Et tredje spørsmål", text: "Svaret." }] },
      { type: "cta", on: true, title: "Fant du ikke svaret?", text: "Spør oss, så svarer vi så fort vi kan.", button: { label: "Kontakt oss", href: "/kontakt" } },
    ],
  },
  {
    id: "ansatte",
    label: "Ansatte",
    text: "Menneskene bak, med navn og hva de gjør.",
    title: "Ansatte",
    blocks: [
      { type: "tekst", on: true, title: "Menneskene bak", text: "Skriv en kort innledning om teamet." },
      { type: "punkter", on: true, title: "", items: [{ title: "Navn", text: "Hva personen gjør, og litt om dem." }, { title: "Navn", text: "Hva personen gjør, og litt om dem." }, { title: "Navn", text: "Hva personen gjør, og litt om dem." }] },
    ],
  },
  {
    id: "bilder",
    label: "Bilder",
    text: "Et galleri fra lokalet, arbeidet eller produktene.",
    title: "Bilder",
    blocks: [
      { type: "tekst", on: true, title: "", text: "Skriv en kort tekst om bildene." },
      { type: "galleri", on: true, title: "", images: [] },
    ],
  },
  {
    id: "tom",
    label: "Tom side",
    text: "Begynn med en tekst, og legg til seksjonene selv.",
    title: "Ny side",
    blocks: [{ type: "tekst", on: true, title: "Overskrift", text: "Skriv teksten her." }],
  },
];

/** A new page from a template, with its own ids and a free address */
export function pageFromTemplate(template: PageTemplate, title: string, taken: string[]): SitePage {
  const slug = freePageSlug(title || template.title, taken);
  return {
    id: `side-${slug}`,
    slug,
    title: title || template.title,
    template: template.id,
    blocks: template.blocks.map((b, i) => ({ ...b, id: `${b.type}-${i + 1}` })),
  };
}

/** The owner's pages that can be shown: all of them while «Egne sider» is on */
export const livePages = (content: SiteContent | undefined, modules: TenantModules) => (modules.pages ? (content?.pages ?? []) : []);

/** The menu without links to own pages that are not there (deleted, or «Egne sider» switched off) */
export function navLinks(links: SiteLink[], content: SiteContent | undefined, modules: TenantModules, oldPages: string[] = []): SiteLink[] {
  const pages = new Set([...livePages(content, modules).map((p) => `/${p.slug}`), ...(modules.pages ? oldPages.map((s) => `/${s}`) : [])]);
  const known = new Set(linkOptions(modules).map((l) => l.href));
  // A page, also with a section on it («/#sortene»)
  const page = (href: string) => href.split("#")[0];
  return liveLinks(links, modules).filter((l) => known.has(page(l.href)) || pages.has(page(l.href)) || !l.href.startsWith("/"));
}

// Backgrounds (Ryan 2026-11-22): a section, the hero, the header or the footer can have one of the site's
// own surfaces, made from its colour, or a colour of the owner's. Text on it is always readable: light
// on dark, dark on light. Inside a surface the template's colours are set again (CSS variables), so
// headings, muted text and buttons follow without each section knowing; cards keep their own (globals.css).

export const SURFACES: { value: Exclude<Surface, `#${string}`>; label: string }[] = [
  { value: "hvit", label: "Hvit" },
  { value: "lys", label: "Lys" },
  { value: "farge", label: "Farge" },
  { value: "mork", label: "Mørk" },
];

export const isSurface = (value: unknown): value is Surface =>
  typeof value === "string" && (["lys", "farge", "mork", "hvit"].includes(value) || /^#[0-9a-f]{6}$/i.test(value));

export interface SurfaceLook {
  /** CSS variables and colours for the element that has the surface */
  style: Record<string, string>;
  /** Light text on it, so the header turns white over it */
  dark: boolean;
}

/** What a surface looks like on a site with this colour */
export function surfaceLook(surface: Surface | undefined, themeColor = "#473b28"): SurfaceLook | null {
  if (!surface || !isSurface(surface)) return null;
  const theme = /^#[0-9a-f]{6}$/i.test(themeColor) ? themeColor : "#473b28";
  const make = (bg: string, fg: string, extra: Record<string, string> = {}): SurfaceLook => ({
    style: {
      background: bg,
      color: fg,
      "--foreground": fg,
      "--muted-foreground": `color-mix(in oklab, ${fg} 68%, transparent)`,
      "--border": `color-mix(in oklab, ${fg} 16%, transparent)`,
      ...extra,
    },
    dark: fg === "#ffffff" || fg === "#f5f5f4",
  });
  switch (surface) {
    case "hvit":
      return make("#ffffff", "#1c1917");
    case "lys":
      return make(`color-mix(in oklab, ${theme} 9%, #faf8f4)`, "#1c1917");
    case "farge": {
      const fg = readableOn(theme);
      // Buttons the other way round, so they show on the colour
      return make(theme, fg, { "--primary": fg, "--primary-foreground": theme });
    }
    case "mork":
      return make(darken(theme, 0.65), "#f5f5f4");
    default: {
      const fg = readableOn(surface);
      return make(surface, fg, fg === "#ffffff" ? {} : { "--primary": "#1c1917", "--primary-foreground": "#ffffff" });
    }
  }
}
