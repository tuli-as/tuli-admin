// Det andre plugins og kjernen får bruke fra timebestillingen (docs/plugins.md, fase 4): timene og oppsettet
// (data, settings), å endre og avbestille en time (manage, også for MCP), reglene for avbestilling (rules) og
// prisradene for behandlinger (price-rows). Alt annet i pluginen er internt. Oslo-tiden (src/lib/booking/time.ts)
// er kjernens og ligger der den er, fordi kassen og journalen bruker den.
export * from "./lib/data";
export * from "./lib/manage";
export * from "./lib/settings";
export * from "./lib/rules";
export * from "./lib/price-rows";
