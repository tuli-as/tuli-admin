// Old addresses of a business sent on to new ones (settings.redirects, Ryan 2026-11-26), such as after moving
// from another site: «/sort/:slug» → «/produkter/:slug». Pure code, used by src/proxy.ts and scripts/tenant.ts.
//
// - «:name» is one part of the address, and «:name*» last in it is the rest, or nothing: «/pages/:rest*».
// - The first one that fits is used, so put the exact addresses before the ones with «:».
// - Upper and lower case are the same, and so are «®» and «%C2%AE».
// - The new address is on the site itself, or a file in a picture store (Vercel Blob), where a business's own
//   files are: never anywhere else.

export interface Redirect {
  from: string;
  to: string;
}

const NAME = /^:[a-z]\w*$/i;
const REST = /^:([a-z]\w*)\*$/i;

const decoded = (part: string) => {
  try {
    return decodeURIComponent(part).toLowerCase();
  } catch {
    return part.toLowerCase();
  }
};
const partsOf = (path: string) => path.replace(/\/+$/, "").split("/");

/** An address on the site itself: never «//example.com» or «/\example.com», which browsers read as another site */
const isLocal = (path: unknown): path is string => typeof path === "string" && /^\/(?![/\\])/.test(path);

/** A file in a Vercel Blob store. The host is written out in the list, so no part of an old address can change it */
const isStored = (path: unknown): path is string => typeof path === "string" && /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^/\\]/.test(path);

interface Compiled {
  parts: string[];
  rest: string | null;
  to: string;
}

// A shop moved from Shopify can have hundreds and this runs on every request, so a list is only prepared once
const compiled = new WeakMap<readonly Redirect[], Compiled[]>();
function compile(list: readonly Redirect[]): Compiled[] {
  let out = compiled.get(list);
  if (!out) {
    out = list
      .filter((r) => isLocal(r?.from) && (isLocal(r?.to) || isStored(r?.to)))
      .map((r) => {
        const parts = partsOf(r.from);
        const rest = REST.exec(parts[parts.length - 1])?.[1] ?? null;
        if (rest) parts.pop();
        return { parts: parts.map((p) => (NAME.test(p) ? p : decoded(p))), rest, to: r.to };
      });
    compiled.set(list, out);
  }
  return out;
}

/** The visitor's own ?… first, then what the new address adds or replaces */
function withSearch(to: string, search: string): string {
  const [path, own] = to.split("?");
  if (!own) return path + search;
  const all = new URLSearchParams(search);
  new URLSearchParams(own).forEach((value, key) => all.set(key, value));
  return `${path}?${all}`;
}

/** The new address for an old one, or null */
export function redirectFor(pathname: string, redirects: readonly Redirect[] | undefined, search = ""): string | null {
  if (!redirects?.length) return null;
  const raw = partsOf(pathname);
  const parts = raw.map(decoded);
  for (const r of compile(redirects)) {
    if (r.rest ? parts.length < r.parts.length : parts.length !== r.parts.length) continue;
    const values = new Map<string, string>();
    const match = r.parts.every((p, i) => {
      if (!NAME.test(p)) return p === parts[i];
      values.set(p.slice(1), raw[i]);
      return Boolean(raw[i]);
    });
    if (!match) continue;
    if (r.rest) values.set(r.rest, raw.slice(r.parts.length).join("/"));
    const to = r.to.replace(/(?<=\/|^):([a-z]\w*)\*?/gi, (all, name: string) => values.get(name) ?? all);
    // Never to itself, or off the site through a part of the address
    if (!(isLocal(to) || isStored(to)) || decoded(to) === decoded(pathname)) return null;
    return withSearch(to, search);
  }
  return null;
}

/** What is wrong with a list before it is saved; empty when it is fine */
export function redirectProblems(list: unknown): string[] {
  if (!Array.isArray(list)) return ["Listen må være [{ \"from\": \"/gammel\", \"to\": \"/ny\" }, …]"];
  const seen = new Set<string>();
  return list.flatMap((r: Partial<Redirect> | null, i) => {
    const where = `Nr. ${i + 1} (${r?.from ?? "?"})`;
    if (!isLocal(r?.from)) return [`${where}: den gamle adressen må begynne med én «/»`];
    if (!isLocal(r?.to) && !isStored(r?.to)) return [`${where}: den nye adressen må begynne med én «/», eller være en fil i bildelageret`];
    if (/[?#]/.test(r.from)) return [`${where}: den gamle adressen kan ikke ha «?» eller «#»`];
    const key = partsOf(r.from).map(decoded).join("/");
    if (seen.has(key)) return [`${where}: står to ganger`];
    seen.add(key);
    const names = new Set([...r.from.matchAll(/:([a-z]\w*)/gi)].map((m) => m[1]));
    const missing = [...r.to.split("?")[0].matchAll(/(?<=\/|^):([a-z]\w*)/gi)].map((m) => m[1]).filter((n) => !names.has(n));
    if (missing.length) return [`${where}: «:${missing[0]}» står ikke i den gamle adressen`];
    return [];
  });
}
