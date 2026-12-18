// Moving a business's files from public/ in the code to its own picture store (scripts/flytt-filer.ts). Pure code:
// where a file goes in the store, and how its old address is swapped for the new one in the business's texts.

/** Where the files go in the store: the same name as before, so one rule sends all the old addresses on */
export const FILES_PREFIX = "nettside/filer";

const TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  mp4: "video/mp4",
};

/** The content type, or null for a file that does not belong in a picture store (pages, fonts, styles) */
export const typeOf = (file: string) => TYPES[file.split(".").pop()!.toLowerCase()] ?? null;

export type AddressMap = Record<string, string>;

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Swaps every address in `map` in a text. Only whole addresses: «/a.jpg» is left alone in «/b/a.jpg» and «/a.jpg.webp»,
 * and in an address on another site. `sites` are the business's own (https://example.no), whose full addresses are swapped too.
 */
export function swapInText(text: string, map: AddressMap, sites: string[] = []): string {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  if (!keys.some((k) => text.includes(k))) return text;
  const site = sites.length ? `(?:${sites.map(escaped).join("|")})?` : "";
  const find = new RegExp(`(?<![\\w.\\-/%])${site}(${keys.map(escaped).join("|")})(?![\\w\\-/%]|\\.\\w)`, "g");
  return text.replace(find, (_, old: string) => map[old]);
}

/** The same in every text in a value from the database (a text, a list, or JSON); the rest is left as it is */
export function swapInValue<T>(value: T, map: AddressMap, sites: string[] = []): T {
  if (typeof value === "string") return swapInText(value, map, sites) as T;
  if (Array.isArray(value)) return value.map((v) => swapInValue(v, map, sites)) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype)
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapInValue(v, map, sites)])) as T;
  return value;
}

/** What is wrong with a map before it is used; empty when it is fine */
export function mapProblems(map: unknown): string[] {
  if (!map || typeof map !== "object" || Array.isArray(map)) return ["Filen må være { \"/gammel.webp\": \"ny adresse\" }"];
  const all = Object.entries(map as AddressMap);
  if (!all.length) return ["Ingen adresser i filen"];
  return all.flatMap(([from, to]) => {
    if (!/^\/[^/\\\s"']+(\/[^/\\\s"']+)*\.\w+$/.test(from)) return [`«${from}» er ikke adressen til en fil på nettsiden`];
    if (typeof to !== "string" || !/^(\/[^/\\\s"']|https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^/\\\s"'])[^\s"']*$/.test(to)) return [`«${from}»: den nye adressen må være på nettsiden eller i bildelageret`];
    return [];
  });
}
