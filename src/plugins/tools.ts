import "server-only";
import type { Operation, PluginTools } from "./define-tools";
import { PLUGIN_SCOPES } from "./registry";
import booking from "./booking/tools";
import shop from "./shop/tools";
import giftCards from "./giftCards/tools";

// Verktøyene pluginene gir en AI-assistent (src/plugins/<id>/tools.ts, docs/plugins.md fase 6), i rekkefølgen
// assistenten ser dem. Bare på serveren. Kjernens egne (bedriften og kundene) står i src/lib/api/operations.ts.

const TOOLS: PluginTools[] = [booking, shop, giftCards];

// Et verktøy bruker bare tilganger som står i pluginens manifest, så eieren ser hva en nøkkel kan gjøre
const undeclared = TOOLS.flatMap((p) => p.tools.filter((t) => !PLUGIN_SCOPES.some((s) => s.id === t.scope && s.modules.includes(p.id))).map((t) => `${p.id}/${t.name} (${t.scope})`));
if (undeclared.length) throw new Error(`Tilgangen står ikke i manifestet: ${undeclared.join(", ")}`);

/** Verktøyene, hvert bare når pluginen det hører til, er på */
export const PLUGIN_TOOLS: Operation[] = TOOLS.flatMap((p) => p.tools.map((t) => ({ ...t, modules: [p.id] })));
