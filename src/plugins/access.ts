// Tilgangene en plugin laget med SDK-en kan be om (docs/plugins.md, fase 6), med ordene eieren ser på Funksjoner før
// pluginen slås på. Hver tilgang er én del av SDK-en (`entry`), og src/plugins/sdk.test.ts sjekker at pluginen bruker
// nøyaktig de delene manifestet sier. Pluginene til Tuli bruker kjernen direkte og har ikke `access`. Ren kode.

/** Versjonen av SDK-en. Øker når noe i src/plugin-sdk endres slik at en plugin må endres; nye ting alene øker den ikke. */
export const SDK_VERSION = 1;

export const ACCESS = {
  data: { entry: "db", label: "Lagrer og leser data i databasen deres" },
  kunder: { entry: "customers", label: "Ser navn og e-post til kunden som er logget inn" },
  epost: { entry: "email", label: "Sender e-post fra bedriften" },
  varsler: { entry: "push", label: "Sender varsler til telefonene deres" },
  betaling: { entry: "payments", label: "Tar betalt av kundene på nett, til kontoen deres" },
  ai: { entry: "tools", label: "Gir verktøy til AI-assistenter dere lager en nøkkel til" },
  nett: { entry: "http", label: "Henter fra og sender til andre tjenester på nettet" },
} as const satisfies Record<string, { entry: string; label: string }>;

export type Access = keyof typeof ACCESS;

/**
 * Det en plugin melder inn, med id-en som tekst: i SDK-en typesjekkes den også før den står i registeret
 * (examples/gjestebok). Registeret og testene sjekker id-en når den er lagt inn.
 */
export type WithId<T extends { id: string }> = Omit<T, "id"> & { id: string };

/** Delene av SDK-en alle plugins kan bruke, uten en tilgang */
export const OPEN_ENTRIES = ["admin", "site", "blocks", "server", "ui"] as const;
