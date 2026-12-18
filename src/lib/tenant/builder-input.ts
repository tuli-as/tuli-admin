// What the website builder sends (untrusted JSON), as the website in the shapes self-serve.ts checks
// further. Every field the builder can set must be read here, or publishing throws it away (Honning
// Hyll's design, 2026-11-27); builder-input.test.ts checks that his site comes through whole.
import { isSurface } from "@/lib/tenant/site-design";
import { cleanTones } from "@/lib/tenant/luftig";
import type { SiteInput } from "@/lib/tenant/self-serve";
import type { PhotoCredit, SiteBlock, SiteElement, SiteLink, SitePage, TextLooks } from "@/lib/tenant/types";

const lines = (value: string) => value.split("\n").map((l) => l.trim()).filter(Boolean);

/** «Mandag–fredag: 09–17» per line → opening hours */
export function openingHours(value: string) {
  return lines(value)
    .slice(0, 10)
    .map((l) => {
      const [days, ...rest] = l.split(":");
      return { days: days.trim(), hours: rest.join(":").trim(), schema: "" };
    })
    .filter((h) => h.days && h.hours);
}

export const asLinks = (value: unknown): SiteLink[] =>
  Array.isArray(value) ? value.filter((l) => l && typeof l.label === "string" && typeof l.href === "string").map((l) => ({ label: l.label, href: l.href, ...(l.wide === true ? { wide: true as const } : {}) })) : [];

/** The hero's buttons, with their look as it came (checked in self-serve.ts) */
export const asButtons = (value: unknown): SiteLink[] =>
  Array.isArray(value)
    ? value
        .filter((l) => l && typeof l.label === "string" && typeof l.href === "string")
        .map((l) => ({ label: l.label, href: l.href, ...(typeof l.variant === "string" ? { variant: l.variant } : {}), ...(l.look && typeof l.look === "object" ? { look: l.look } : {}) }))
    : [];

export const asCredit = (value: unknown): PhotoCredit | undefined => {
  const v = value as PhotoCredit | undefined;
  return v && typeof v.name === "string" && typeof v.url === "string" ? { name: v.name, url: v.url } : undefined;
};

/** The website as the builder keeps it: like SiteInput, with the opening hours as text */
export type BuilderSite = Omit<SiteInput, "openingHours"> & { openingHours: string };

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** The changes to the texts on the functions' own pages (SiteDraft.texts), checked further in cleanSite */
function textsOf(value: unknown): Record<string, string> | undefined {
  const entries = Object.entries(obj(value))
    .filter(([key, text]) => key.length <= 60 && typeof text === "string")
    .slice(0, 60)
    .map(([key, text]) => [key, (text as string).slice(0, 2000)] as const);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/** What the builder sent (untrusted JSON) as the website, in the shapes self-serve.ts checks further */
export function fromBuilder(raw: unknown): SiteInput {
  const site = obj(raw);
  const content = obj(site.content);
  const hero = obj(content.hero);
  const about = obj(content.about);
  const design = obj(site.design);
  const nav = site.nav ? obj(site.nav) : null;
  const social = obj(site.social);
  const cta = nav && nav.cta ? obj(nav.cta) : null;
  const pick = <T extends string>(value: unknown, options: readonly T[]) => (options.includes(value as T) ? (value as T) : undefined);
  const surfaceOf = (value: unknown) => (isSurface(value) ? value : undefined);
  return {
    content: {
      hero: {
        title: str(hero.title, 200),
        text: str(hero.text, 600),
        image: str(hero.image, 500) || undefined,
        imageCredit: asCredit(hero.imageCredit),
        buttons: Array.isArray(hero.buttons) ? asButtons(hero.buttons) : undefined,
        height: pick(hero.height, ["hel", "stor", "middels", "liten"] as const),
        // Ryan 2026-11-26/27 (from customers' sites, for everyone); checked further in cleanSite. They
        // were left out here, so publishing threw them away (2026-11-27)
        video: str(hero.video, 500) || undefined,
        mobileVideo: str(hero.mobileVideo, 500) || undefined,
        mobileImage: str(hero.mobileImage, 500) || undefined,
        imageAlt: str(hero.imageAlt, 200) || undefined,
        mobileStack: str(hero.mobileStack, 7) ? (str(hero.mobileStack, 7) as `#${string}`) : undefined,
        stamp: str(hero.stamp, 500) || undefined,
        shade: hero.shade === false ? false : undefined,
        align: pick(hero.align, ["midten"] as const),
        edge: pick(hero.edge, ["bolge"] as const),
        edgeColor: str(hero.edgeColor, 7) ? (str(hero.edgeColor, 7) as `#${string}`) : undefined,
        bg: surfaceOf(hero.bg),
        looks: hero.looks as TextLooks | undefined,
        elements: Array.isArray(hero.elements) ? (hero.elements as SiteElement[]) : undefined,
        columns: hero.columns === 2 || hero.columns === 3 ? hero.columns : undefined,
        ordered: hero.ordered === true ? true : undefined,
      },
      about: {
        title: str(about.title, 200),
        text: str(about.text, 6000),
        image: str(about.image, 500) || undefined,
        imageCredit: asCredit(about.imageCredit),
        looks: about.looks as TextLooks | undefined,
        hide: Array.isArray(about.hide) ? (about.hide as ("title" | "text")[]) : undefined,
      },
      offers: (Array.isArray(content.offers) ? content.offers : []).map((o) => str(o, 200).trim()).filter(Boolean).slice(0, 8),
      blocks: Array.isArray(content.blocks) ? (content.blocks as SiteBlock[]) : undefined,
      pages: Array.isArray(content.pages) ? (content.pages as SitePage[]) : undefined,
    },
    design: {
      buttons: pick(design.buttons, ["rund", "myk", "firkantet"] as const),
      cards: pick(design.cards, ["rund", "myk", "firkantet"] as const),
      font: pick(design.font, ["klassisk", "moderne", "bodoni"] as const),
      // Ryan 2026-11-26 (a customer's); checked further in cleanSite
      text: pick(design.text, ["figtree"] as const),
      accent: str(design.accent, 7) ? (str(design.accent, 7) as `#${string}`) : undefined,
      logo: pick(design.logo, ["bred"] as const),
      buttonText: pick(design.buttonText, ["store"] as const),
      footerLogo: str(design.footerLogo, 500) || undefined,
      footerLinksTitle: str(design.footerLinksTitle, 40) || undefined,
      layout: pick(design.layout, ["luftig", "rolig"] as const),
      tones: cleanTones(design.tones),
      footerText: str(design.footerText, 200) || undefined,
      header: surfaceOf(design.header),
      footer: surfaceOf(design.footer),
      page: surfaceOf(design.page),
      footerLinks: Array.isArray(design.footerLinks) ? asLinks(design.footerLinks) : undefined,
      footerMember: design.footerMember === false ? false : undefined,
      footerPayments: design.footerPayments === false ? false : undefined,
    },
    nav: nav
      ? {
          items: asLinks(nav.items),
          cta: cta && typeof cta.label === "string" && typeof cta.href === "string" ? { label: cta.label, href: cta.href, show: cta.show !== false } : null,
          account: nav.account !== false,
          cart: nav.cart !== false,
          social: nav.social === true ? true : undefined,
          search: asLinks([nav.search])[0],
          note: str(nav.note, 80) || undefined,
        }
      : undefined,
    social: { instagram: str(social.instagram, 300), facebook: str(social.facebook, 300), tiktok: str(social.tiktok, 300), linkedin: str(social.linkedin, 300), x: str(social.x, 300) },
    themeColor: str(site.themeColor, 7),
    logo: str(site.logo, 500),
    tagline: str(site.tagline, 160),
    phone: str(site.phone, 30),
    email: str(site.email, 120),
    address: str(site.address, 200),
    openingHours: openingHours(str(site.openingHours, 1000)),
    ...(textsOf(site.texts) ? { texts: textsOf(site.texts) } : {}),
  };
}

