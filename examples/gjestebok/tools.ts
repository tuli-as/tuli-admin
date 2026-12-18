import { definePluginTools, tool } from "@tuli/plugin-sdk/tools";
import { venter } from "./lib/data";

// Verktøyet en AI-assistent får når eieren har laget en nøkkel med «gjestebok:les». Bare antallet: hilsenene og navnene
// er skrevet av besøkende, og tekst fra ukjente skal ikke inn i en assistent som kan gjøre ting hos bedriften.

const hilsenerSomVenter = tool({
  name: "hilsener_som_venter",
  title: "Hilsener som venter",
  description: "Hvor mange hilsener i gjesteboken som venter på at bedriften godkjenner dem.",
  scope: "gjestebok:les",
  input: {},
  changes: false,
  run: async () => ({ ok: true, data: { antall: await venter() } }),
});

export default definePluginTools({ id: "gjestebok", tools: [hilsenerSomVenter] });
