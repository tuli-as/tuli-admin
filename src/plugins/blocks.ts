import "server-only";
import type { BlockView, PluginBlocks } from "./define-blocks";

// Seksjonene pluginene tegner selv (src/plugins/<id>/blocks.tsx, docs/plugins.md fase 6). Bare på serveren.

const BLOCKS: PluginBlocks[] = [];

const VIEWS: Record<string, BlockView> = Object.fromEntries(BLOCKS.flatMap((b) => Object.entries(b.views)));

export const pluginBlockView = (type: string): BlockView | undefined => VIEWS[type];
