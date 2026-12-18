import type { ReactNode } from "react";
import type { PluginId } from "./registry";

// Hvordan seksjonene en plugin har på forsiden, tegnes (docs/plugins.md, fase 6), i src/plugins/<id>/blocks.tsx.
// Standardmalen (src/components/sites/standard/Blocks.tsx) lager rammen, overskriften eieren kan skrive i og det eieren
// har lagt til; pluginen gir innholdet. Seksjonene til Tulis egne funksjoner tegnes fortsatt i Blocks.tsx.

export interface BlockView {
  /** Overskriften til eieren skriver sin egen */
  title: string;
  /** Det eieren ser i redigereren når det ikke er noe å vise ennå; besøkende ser da ingenting */
  empty: string;
  /** Innholdet, eller null når det ikke er noe å vise */
  render: () => Promise<ReactNode> | ReactNode;
}

export interface PluginBlocks {
  id: PluginId;
  /** Etter navnet på seksjonen i site.ts */
  views: Record<string, BlockView>;
}

export const definePluginBlocks = (blocks: PluginBlocks) => blocks;
