import { PLUGIN_TEXTS } from "@/plugins/site";
import { moduleOn } from "./modules";
import type { TenantModules } from "./types";

// What the builder may save of a business's own texts (cleanSite and saveSite in self-serve.ts). Pure code.

/** A picture the site can show: one uploaded here (https), or a path on the site, as in self-serve.ts */
const picture = (value: string) => {
  const url = value.trim().slice(0, 500);
  return url.startsWith("https://") || (url.startsWith("/") && !url.startsWith("//")) ? url : undefined;
};

/**
 * The texts a business writes itself on the pages of its functions (PLUGIN_TEXTS, Ryan 2026-12-15). Only
 * the fields that were changed come here; an empty one goes back to the standard text. Only the fields of
 * functions that are on: with `skipOthers`, another is left out (a draft from before a function was
 * switched off), otherwise it is an error.
 */
export function cleanCopy(changes: unknown, modules: TenantModules, { skipOthers = false } = {}): { set: Record<string, string>; remove: string[] } | string {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return "Ingen endringer.";
  const fields = new Map(PLUGIN_TEXTS.filter((p) => moduleOn(modules, p.module)).flatMap((p) => p.fields.map((f) => [f.key as string, f] as const)));
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [key, value] of Object.entries(changes as Record<string, unknown>)) {
    const field = fields.get(key);
    if (!field && skipOthers) continue;
    if (!field || typeof value !== "string") return "Denne teksten kan ikke endres her.";
    const text = field.image ? (value.trim() ? picture(value) : "") : field.rows ? value.replace(/\r\n/g, "\n").trim().slice(0, 2000) : value.replace(/\s+/g, " ").trim().slice(0, 300);
    if (text === undefined) return "Bildet må være lastet opp her eller hentet fra Unsplash.";
    if (text) set[key] = text;
    else remove.push(key);
  }
  return { set, remove };
}


/**
 * The changes to the texts in a draft (SiteDraft.texts: the text, or "" = back to the standard one) as
 * what to set and what to remove from settings.copy
 */
export function textChanges(texts: Record<string, string>): { set: Record<string, string>; remove: string[] } {
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [key, value] of Object.entries(texts)) {
    if (value) set[key] = value;
    else remove.push(key);
  }
  return { set, remove };
}

/** The business's own texts with the changes in a draft laid over, as they will be when it is published */
export function withTexts<T extends Partial<Record<string, string>>>(copy: T | undefined, texts: Record<string, string>): T {
  const { set, remove } = textChanges(texts);
  const out: Partial<Record<string, string>> = { ...copy, ...set };
  for (const key of remove) delete out[key];
  return out as T;
}
