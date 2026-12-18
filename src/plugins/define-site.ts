import type { BlockKind } from "@/lib/tenant/site-design";
import type { CopyKey } from "@/lib/tenant/copy-keys";
import type { SiteLink } from "@/lib/tenant/types";
import type { PluginId } from "./registry";

// Det en plugin legger til på nettsiden (docs/plugins.md, fase 2), i src/plugins/<id>/site.ts: seksjonene den viser
// på forsiden, og lenkene til sidene sine. Ren kode uten server og uten React. Hvordan seksjonene tegnes, står
// fortsatt i src/components/sites/standard/Blocks.tsx (flyttes i fase 4).

/** En seksjon som viser funksjonens egne data. Den er på nettsiden bare mens pluginen er på. */
export interface PluginBlock extends Omit<BlockKind, "group" | "module"> {
  /** Plassen i listen over seksjoner man kan legge til */
  order: number;
  /** Plassen på en ny forside; uten den kommer seksjonen ikke av seg selv. Den første er den som legges til når pluginen slås på. */
  home?: number;
}

type Link = SiteLink & { order: number };

/** Én tekst bedriften kan skrive selv (settings.copy, src/lib/tenant/copy-keys.ts) */
export interface PluginTextField {
  key: CopyKey;
  label: string;
  hint?: string;
  /** Flere linjer: antall rader i feltet */
  rows?: number;
  /** Et bilde i stedet for tekst */
  image?: boolean;
}

/**
 * Tekstene på pluginens egen side som bedriften kan skrive selv, i byggeren ved siden av siden
 * (Ryan 2026-12-15). Tomt felt = standardteksten.
 */
export interface PluginTexts {
  page: { label: string; href: string };
  fields: PluginTextField[];
}

export interface PluginSite {
  id: PluginId;
  blocks?: Record<string, PluginBlock>;
  links?: {
    /** I listen over sider en knapp eller et menypunkt kan gå til, med plassen i den */
    option?: Link;
    /** I menyen før eieren har laget sin egen */
    nav?: Link;
    /** Under «Snarveier» i footeren før eieren har valgt selv */
    footer?: Link;
  };
  texts?: PluginTexts;
}

/** Gir tilbake det samme, med navnene på seksjonene som typer */
export const definePluginSite = <const S extends PluginSite>(site: S) => site;
