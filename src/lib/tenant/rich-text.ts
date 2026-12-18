import { cleanButtonLook, cleanColour, colourCss } from "./looks";
import type { SiteElement, TextLook, TextLooks } from "./types";

/**
 * Texts on the standard site may have bold, italics and links (Ryan 2026-11-22: links to the site's own
 * pages or another address). They are kept as a small markup, never as HTML, so nothing the owner (or
 * anyone) sends can put code on the page: the page draws them as React elements, and the editor
 * (PreviewBridge) turns what was written back into the markup.
 *
 *   **bold**   _italics_   [the link's text](/side or https://…)   \* a star, \_ \[ \] as they are
 *
 * Italics have their own mark, so italics at the end of something bold (**a _b_**) read back the same.
 *
 * A paragraph ends at a blank line, and a single line break stays one.
 */

export type RichNode = string | { b: RichNode[] } | { i: RichNode[] } | { a: string; c: RichNode[] };

/** A link the site may show: a page on the site, another site over https, e-mail or a phone number */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (!href || href.length > 500 || /\s/.test(href)) return null;
  if (href.startsWith("/") && !href.startsWith("//") && !href.includes("\\")) return href;
  if (/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(href)) return href;
  if (/^tel:\+?[0-9]{3,15}$/.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export const isExternal = (href: string) => !href.startsWith("/");

/** The markup as parts; marks that are not closed, and links that are not allowed, are plain text */
export function parseRich(src: string): RichNode[] {
  let pos = 0;
  type Stop = "**" | "_" | "]" | null;
  const run = (stop: Stop): { nodes: RichNode[]; closed: boolean } => {
    const nodes: RichNode[] = [];
    let buf = "";
    const flush = () => {
      if (buf) nodes.push(buf);
      buf = "";
    };
    while (pos < src.length) {
      const ch = src[pos];
      if (ch === "\\" && pos + 1 < src.length) {
        buf += src[pos + 1];
        pos += 2;
        continue;
      }
      if (stop === "**" && src.startsWith("**", pos)) {
        pos += 2;
        flush();
        return { nodes, closed: true };
      }
      if (stop === "_" && ch === "_") {
        pos += 1;
        flush();
        return { nodes, closed: true };
      }
      if (stop === "]" && ch === "]") {
        pos += 1;
        flush();
        return { nodes, closed: true };
      }
      const bold = ch === "*" && src.startsWith("**", pos);
      if (bold || ch === "_" || ch === "[") {
        const start = pos;
        pos += bold ? 2 : 1;
        const inner = run(bold ? "**" : ch === "_" ? "_" : "]");
        let node: RichNode | null = null;
        if (inner.closed && inner.nodes.length) {
          if (bold) node = { b: inner.nodes };
          else if (ch === "_") node = { i: inner.nodes };
          else {
            const m = /^\(([^()\s]{1,500})\)/.exec(src.slice(pos));
            const href = m && safeHref(m[1]);
            if (m) pos += m[0].length;
            // A link that is not allowed keeps its text
            node = href ? { a: href, c: inner.nodes } : null;
            if (!href && m) {
              flush();
              nodes.push(...inner.nodes);
              continue;
            }
          }
        }
        if (node) {
          flush();
          nodes.push(node);
        } else {
          // Not a mark after all: the character is text
          pos = start + 1;
          buf += ch;
        }
        continue;
      }
      buf += ch;
      pos += 1;
    }
    flush();
    return { nodes, closed: stop === null };
  };
  return run(null).nodes;
}

const escape = (text: string) => text.replace(/[\\*_[\]]/g, (c) => `\\${c}`);

/** Parts back to the markup */
export function serializeRich(nodes: RichNode[]): string {
  return nodes
    .map((n) => {
      if (typeof n === "string") return escape(n);
      if ("b" in n) return `**${serializeRich(n.b)}**`;
      if ("i" in n) return `_${serializeRich(n.i)}_`;
      return `[${serializeRich(n.c)}](${n.a})`;
    })
    .join("");
}

/** Just the words, for search engines, alt texts and e-mails */
export function plainText(text: string | undefined): string {
  if (!text) return "";
  const flat = (nodes: RichNode[]): string => nodes.map((n) => (typeof n === "string" ? n : flat("b" in n ? n.b : "i" in n ? n.i : n.c))).join("");
  return flat(parseRich(text));
}

/** What the editor sent, as markup the site may show: links that are not allowed lose their link */
export function cleanRich(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\r/g, "").trim().slice(0, max);
  return text ? serializeRich(parseRich(text)) : undefined;
}

const FONTS = ["klassisk", "moderne", "elegant"] as const;
const SIZES = ["s", "m", "l", "xl"] as const;
const ALIGNS = ["venstre", "midten", "hoyre"] as const;
const TAGS = ["h1", "h2", "h3", "p", "over"] as const;

export function cleanLook(value: unknown): TextLook | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as TextLook;
  const look: TextLook = {
    font: FONTS.includes(v.font as never) ? v.font : undefined,
    size: SIZES.includes(v.size as never) ? v.size : undefined,
    align: ALIGNS.includes(v.align as never) ? v.align : undefined,
    color: cleanColour(v.color),
    tag: TAGS.includes(v.tag as never) && v.tag !== "p" ? v.tag : undefined,
    logo: v.logo === true && (v.tag === "h1" || v.tag === "h2") ? true : undefined,
    line: v.line === true && v.tag === "over" ? true : undefined,
  };
  return look.font || look.size || look.align || look.color || look.tag || look.logo ? look : undefined;
}

export function cleanLooks(value: unknown, fields: readonly string[]): TextLooks | undefined {
  if (!value || typeof value !== "object") return undefined;
  const out: TextLooks = {};
  for (const f of fields) {
    const look = cleanLook((value as Record<string, unknown>)[f]);
    if (look) out[f] = look;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The data attributes the site draws a look with (globals.css) */
export function lookAttrs(look: TextLook | undefined): Record<string, string> {
  const a: Record<string, string> = {};
  if (look?.font) a["data-font"] = look.font;
  if (look?.size) a["data-str"] = look.size;
  if (look?.align) a["data-juster"] = look.align;
  // Read back by the text toolbar (PreviewBridge); the colour itself is lookStyle
  if (look?.color) a["data-farge"] = look.color;
  if (look?.tag) a["data-tagg"] = look.tag;
  if (look?.logo) a["data-logo"] = "";
  if (look?.line && look.tag === "over") a["data-strek"] = "";
  return a;
}

/** A text's own colour, as a style */
export function lookStyle(look: TextLook | undefined): { color: string } | undefined {
  const color = colourCss(look?.color);
  return color ? { color } : undefined;
}

/** A video the site can show: YouTube or Vimeo in their player, or a file over https */
export function videoSource(value: unknown): { kind: "youtube" | "vimeo"; src: string } | { kind: "fil"; src: string } | null {
  const href = typeof value === "string" ? safeHref(value) : null;
  if (!href || !href.startsWith("https://")) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^(www|m)\./, "");
  const yt =
    host === "youtu.be" ? url.pathname.slice(1) : host === "youtube.com" ? (url.searchParams.get("v") ?? /^\/(?:embed|shorts|live)\/([\w-]+)/.exec(url.pathname)?.[1]) : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${yt}` };
  const vimeo = host === "vimeo.com" || host === "player.vimeo.com" ? /(\d{6,12})/.exec(url.pathname)?.[1] : null;
  if (vimeo) return { kind: "vimeo", src: `https://player.vimeo.com/video/${vimeo}?dnt=1` };
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return { kind: "fil", src: href };
  return null;
}

/**
 * The elements as the editor sent them, with only what each kind may have. `link` says whether a
 * button's address is allowed (a page on the site, or another site).
 */
export function cleanElements(value: unknown, link: (href: string) => string | null, picture: (v: unknown) => string | undefined): SiteElement[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: SiteElement[] = [];
  const seen = new Set<string>();
  for (const e of value.slice(0, 12) as SiteElement[]) {
    if (!e || typeof e !== "object") continue;
    let id = typeof e.id === "string" ? e.id.replace(/[^a-z0-9-]/gi, "").slice(0, 40) : "";
    if (!id || seen.has(id)) id = `el-${out.length}-${Math.random().toString(36).slice(2, 7)}`;
    seen.add(id);
    if (e.kind === "tekst") out.push({ id, kind: "tekst", text: cleanRich(e.text, 3000) ?? "", look: cleanLook(e.look) });
    else if (e.kind === "bilde") {
      // Kept while a picture is being chosen; visitors see it only with one
      const src = picture(e.src) ?? "";
      out.push({ id, kind: "bilde", src, alt: typeof e.alt === "string" ? e.alt.trim().slice(0, 200) || undefined : undefined, credit: unsplashCredit(e.credit, src), size: e.size === "liten" || e.size === "stor" ? e.size : undefined, heading: e.heading === true ? true : undefined, mobileSrc: picture(e.mobileSrc) });
    } else if (e.kind === "video") {
      // Kept while it is being filled in; drawn only when it is a video the site can show
      const url = typeof e.url === "string" ? e.url.trim().slice(0, 500) : "";
      out.push({ id, kind: "video", url: url && videoSource(url) ? url : "" });
    } else if (e.kind === "knapp") {
      const href = typeof e.href === "string" ? link(e.href) : null;
      out.push({ id, kind: "knapp", label: typeof e.label === "string" ? e.label.trim().slice(0, 40) : "", href: href ?? "", variant: e.variant === "kant" ? "kant" : undefined, look: cleanButtonLook(e.look) });
    } else if (e.kind === "kort") {
      // Kept empty while it is being written in; visitors see only what has something in it
      const image = picture(e.image);
      const href = typeof e.href === "string" && e.href.trim() ? link(e.href) : null;
      out.push({
        id,
        kind: "kort",
        title: cleanRich(e.title, 200) ?? "",
        text: cleanRich(e.text, 1000),
        image,
        alt: image && typeof e.alt === "string" ? e.alt.trim().slice(0, 200) || undefined : undefined,
        credit: image ? unsplashCredit(e.credit, image) : undefined,
        href: href ?? undefined,
        looks: cleanLooks(e.looks, ["title", "text"]),
        // Ryan 2026-11-26: its link's words, a line under the title, more behind «Les mer», and its layout
        cta: href ? cleanRich(e.cta, 40)?.replace(/\s+/g, " ") || undefined : undefined,
        subtitle: cleanRich(e.subtitle, 120),
        more: cleanRich(e.more, 4000),
        open: e.open === true ? true : undefined,
        shape: e.shape === "kvadrat" || e.shape === "staende" ? e.shape : undefined,
      });
    } else if (e.kind === "liste") {
      // Kept empty while it is being written in; visitors see only the points with words
      const items = (Array.isArray(e.items) ? e.items : []).slice(0, 12).map((i) => ({ title: cleanRich(i?.title, 200), text: cleanRich(i?.text, 1000) ?? "" }));
      out.push({ id, kind: "liste", style: e.style === "steg" || e.style === "tall" ? e.style : e.style === "hake" ? "hake" : undefined, items });
    }
  }
  return out;
}

/** Two, three or four columns, or none (under each other) */
export const cleanColumns = (value: unknown): 2 | 3 | 4 | undefined => (value === 2 || value === 3 || value === 4 ? value : undefined);

function unsplashCredit(value: unknown, src: string) {
  const c = value as { name?: unknown; url?: unknown } | undefined;
  return c && src.startsWith("https://images.unsplash.com/") && typeof c.url === "string" && /^https:\/\/unsplash\.com\/@[\w.-]+$/.test(c.url) ? { name: String(c.name).slice(0, 80), url: c.url } : undefined;
}
