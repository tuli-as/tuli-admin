import "server-only";
import sanitizeHtml from "sanitize-html";
import { getSite } from "@/lib/tenant/context";

// Article bodies come from the editor in the admin (and once from Shopify). Only simple
// formatting is kept, so an article can never break the page or carry scripts: headings,
// paragraphs, lists, bold/italic, quotes, links and images.

/** The business's own domain, so links to it are not treated as external */
const ownHost = async () => new URL((await getSite()).siteUrl).host.replace(/^www\./, "");

export async function cleanArticleHtml(html: string): Promise<string> {
  const host = await ownHost();
  const internal = new RegExp(`^https?://(www\\.)?${host.replace(/\./g, "\\.")}(/|$)`);
  return sanitizeHtml(html, {
    allowedTags: ["h2", "h3", "h4", "p", "br", "ul", "ol", "li", "strong", "em", "s", "blockquote", "a", "img", "hr"],
    allowedAttributes: { a: ["href", "target", "rel"], img: ["src", "alt"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    transformTags: {
      // One h1 per page (the title): headings in the text start at h2
      h1: "h2",
      b: "strong",
      i: "em",
      // Links to other sites open in a new tab and pass no referrer
      a: (tagName, attribs) => {
        const external = /^https?:\/\//.test(attribs.href ?? "") && !internal.test(attribs.href ?? "");
        return {
          tagName,
          attribs: external ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs,
        };
      },
    },
    exclusiveFilter: (frame) => ["p", "h2", "h3", "h4", "li"].includes(frame.tag) && !frame.text.trim() && !frame.mediaChildren.length,
  });
}

/** Plain text of an article, e.g. for reading time */
export function articleText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}

/** Minutes to read at about 200 words a minute */
export const readingMinutes = (html: string) => Math.max(1, Math.round(articleText(html).split(" ").length / 200));
