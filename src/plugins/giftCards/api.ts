// Det andre plugins og kjernen får bruke fra gavekort på serveren (docs/plugins.md, fase 4): å finne, lage, bruke og
// betale gavekort. Alt annet i pluginen er internt. Nettbutikken (handlekurven og ordrene), timebestillingen,
// e-postene og API-et bruker dette, og kassen gjennom src/lib/gift-cards.ts, som den alltid har gjort.
export * from "./lib/gift-cards";
