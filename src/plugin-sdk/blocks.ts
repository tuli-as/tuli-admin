import "server-only";
import type { WithId } from "@/plugins/access";
import type { PluginBlocks } from "@/plugins/define-blocks";

// Hvordan seksjonene i site.ts tegnes (src/plugins/<id>/blocks.tsx). Kjernen tegner rammen og overskriften.
export const definePluginBlocks = (blocks: WithId<PluginBlocks>) => blocks as PluginBlocks;
export type { BlockView, PluginBlocks } from "@/plugins/define-blocks";
