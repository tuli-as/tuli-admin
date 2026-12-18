import { COPY_DEFAULTS, type CopyKey } from "./copy-keys";
import type { TenantSettings } from "./types";
import { wordsFor } from "./words";

// A business's own text for a place on the shared site, or the neutral default, with {brand},
// {city} and the other values filled in. A business's own texts are in its settings (settings.copy),
// so its site reads as before. Pure code.

/** «Storgata 2, 2317 Hamar» → «Hamar» */
export function cityOf(address: string): string {
  return /\b\d{4}\s+([^,]+)$/.exec(address.trim())?.[1]?.trim() ?? "";
}

/**
 * The neutral defaults speak of «behandlinger»; a salon or a shop gets its own word (words.ts). The
 * business's own texts are never changed.
 */
function inOwnWords(text: string, settings: Pick<TenantSettings, "industry" | "schema">): string {
  const w = wordsFor(settings);
  if (w.service === "behandling") return text;
  return text
    .replace(/Behandlingene/g, `${w.Services}`)
    .replace(/behandlingene/g, w.services)
    .replace(/Behandlinger/g, w.Services)
    .replace(/behandlinger/g, w.services)
    .replace(/behandling\b/g, w.service);
}

export function copyText(settings: Pick<TenantSettings, "copy" | "industry" | "schema">, key: CopyKey, vars: Record<string, string | number> = {}): string {
  const template = settings.copy?.[key] ?? inOwnWords(COPY_DEFAULTS[key], settings);
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));
}
