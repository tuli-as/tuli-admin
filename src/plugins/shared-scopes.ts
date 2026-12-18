import type { PluginScope } from "./define";

// Tilganger for AI-assistenter som flere plugins deler (docs/plugins.md, fase 6): nøkkelen får verktøyene til dem av
// pluginene som er på. Ren kode: manifestene leser den.

/** Nettbutikken og gavekortene */
export const SALG_LES = { id: "salg:les", area: "salg", label: "Se ordrene og saldoen på gavekort", order: 3 } as const satisfies PluginScope;
