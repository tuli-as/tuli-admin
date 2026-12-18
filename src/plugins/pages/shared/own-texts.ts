import { slugify } from "@/lib/utils";

// The terms and the privacy policy have a text from the platform. A business that has written its own (Admin →
// Mine sider → Vilkår og personvern) has a published text page at one of these addresses, and it is shown instead.
// Pure code: used by the site, the admin and the tests.

export const OWN_TEXTS = [
  { slug: "salgsbetingelser", title: "Salgsbetingelser" },
  { slug: "personvern", title: "Personvernerklæring" },
] as const;

export type OwnTextSlug = (typeof OWN_TEXTS)[number]["slug"];

export const ownTextFor = (slug: string | undefined) => OWN_TEXTS.find((t) => t.slug === slug);

/** A link to this in the text asks about cookies again (OwnTextPage) */
export const CONSENT_LINK = "#informasjonskapsler";

/** From this many headings the page starts with a table of contents */
const TOC_FROM = 4;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const words = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&(#?\w+);/g, (all, name: string) => ENTITIES[name] ?? all).trim();

/**
 * Gives every <h2> in a cleaned text an id, so it can be linked to, and lists them. The number in «7. Angrerett» is
 * not in the id, so a link still fits when a part is added before it. The editor keeps no ids, so they are made here.
 */
export function withHeadings(html: string): { html: string; toc: { id: string; title: string }[] } {
  const toc: { id: string; title: string }[] = [];
  const out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner: string) => {
    const title = words(inner);
    const base = slugify(title.replace(/^\d+[.)]\s*/, "")) || "del";
    let id = base;
    for (let n = 2; toc.some((t) => t.id === id); n++) id = `${base}-${n}`;
    toc.push({ id, title });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, toc: toc.length >= TOC_FROM ? toc : [] };
}
