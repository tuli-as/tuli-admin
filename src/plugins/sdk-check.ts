import { posix } from "node:path";
import ts from "typescript";
import { ACCESS, OPEN_ENTRIES, SDK_VERSION, type Access } from "./access";
import type { PluginManifest } from "./define";

// Sjekker en plugin laget med SDK-en (docs/plugins.md, fase 6), bare i testene: at den ikke bruker kjernen, andre
// plugins eller miljøet, og at tilgangene i manifestet er nøyaktig dem den bruker, så eieren ser det rette på
// Funksjoner. Den leser koden, og er en hjelp i gjennomgangen, ikke et fengsel: en plugin kjører i samme server som
// resten. Derfor tas en plugin fra andre bare inn etter at noen hos Tuli har lest den.

/** npm-pakkene en plugin kan bruke. `next/headers` er ikke med: der ligger innloggingen til den som ser siden. */
export const PACKAGES = ["react", "next/navigation", "next/link", "next/image", "lucide-react", "drizzle-orm", "drizzle-orm/pg-core", "zod", "server-only"];

/**
 * Det som går utenom SDK-en: nettet, miljøet (nøklene) og kode som lages mens appen kjører. Fra
 * sikkerhetsgjennomgangen 2026-12-16 også veiene rundt: konstruktøren (`[].map.constructor("…")` er Function),
 * prototypene, Reflect og Proxy, WebAssembly og `self`.
 */
export const FORBIDDEN = [
  "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "sendBeacon", "process", "globalThis", "global", "self", "eval", "Function", "require", "module", "exports", "dangerouslySetInnerHTML",
  "constructor", "prototype", "__proto__", "getPrototypeOf", "setPrototypeOf", "defineProperty", "Reflect", "Proxy", "WebAssembly", "importScripts", "__defineGetter__", "__lookupGetter__",
];

/** Drizzle-funksjoner som lager noe i databasen med et navn: navnet må begynne med `<id>_` */
const NAMED = ["pgTable", "pgView", "pgMaterializedView", "pgEnum", "pgSequence"];
/** Det som når andre tabeller eller kjører SQL som tekst. Tabellene til et tillegg brukes bare gjennom spørringene i drizzle-orm. */
const NO_RAW = ["sql", "raw", "pgSchema", "pgTableCreator", "customType"];
/** SDK-funksjoner som tar et navn: de navnene pluginen kan bruke */
const OWN_NAME: Record<string, (m: PluginManifest) => string[]> = {
  pluginSettings: (m) => [m.id],
  pushToTeam: (m) => (m.push ?? []).map((p) => p.id),
};
/** Filene som kjøres; resten (.json, .md, bilder) er data */
const CODE = /\.(tsx?|jsx?|mjs|cjs|mts|cts)$/;

const SDK = "@tuli/plugin-sdk";

/** Feilene i en plugin: `files` er filene i src/plugins/<id>/ (uten testene), med stien inni mappen */
export function sdkProblems(manifest: PluginManifest, files: Record<string, string>): string[] {
  const problems: string[] = [];
  const used = new Set<Access>();

  if (manifest.sdk !== SDK_VERSION) problems.push(`Trenger versjon ${manifest.sdk} av SDK-en, og plattformen har ${SDK_VERSION}`);
  if (!manifest.publisher?.trim()) problems.push("Manifestet mangler publisher (hvem som har laget den)");
  if (!manifest.area) problems.push("Manifestet mangler area, så alle med tilgang til admin ville sett den");
  if (manifest.optOut || manifest.follows || manifest.needs) problems.push("optOut, follows og needs er bare for Tulis egne: eieren skal slå den på selv");
  if (manifest.tables) problems.push("Tabellene skal stå i drizzle/schema.ts med migrations: true, ikke i tables");
  if (manifest.migrations && !manifest.access?.includes("data")) problems.push("migrations krever tilgangen data");
  if (manifest.push?.length && !manifest.access?.includes("varsler")) problems.push("push krever tilgangen varsler");
  if (manifest.scopes?.length && !manifest.access?.includes("ai")) problems.push("scopes krever tilgangen ai");

  if (manifest.access?.includes("kunder") && !manifest.privacy?.trim()) problems.push("Tilgangen kunder krever privacy: hva den lagrer om kunden, til personvernerklæringen");

  // openRoutes er åpne også når tillegget er av: bare under dets egne adresser, aldri admin (funn 10)
  for (const r of manifest.openRoutes ?? []) {
    if (!(manifest.routes ?? []).some((own) => under(r, own)) || under(r, "/admin")) problems.push(`openRoutes ${r} er ikke en av dets egne adresser utenfor admin`);
  }

  for (const [file, source] of Object.entries(files)) {
    const at = (text: string) => problems.push(`${file}: ${text}`);
    if (/\.sql$/.test(file)) {
      for (const p of sqlProblems(manifest.id, source)) at(p);
      continue;
    }
    if (!CODE.test(file)) continue;

    const importing = (name: string) => {
      if (name.startsWith(".")) {
        if (posix.normalize(posix.join(posix.dirname(file), name)).startsWith("..")) at(`importerer ${name} utenfor sin egen mappe`);
        return;
      }
      if (PACKAGES.includes(name) || name === SDK) return;
      const entry = name.startsWith(`${SDK}/`) ? name.slice(SDK.length + 1) : null;
      if (entry && (OPEN_ENTRIES as readonly string[]).includes(entry)) return;
      const access = (Object.keys(ACCESS) as Access[]).find((a) => ACCESS[a].entry === entry);
      if (access) used.add(access);
      else at(`importerer ${name}, som ikke er en del av SDK-en`);
    };

    const visit = (node: ts.Node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) importing(node.moduleSpecifier.text);
      else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) importing(node.argument.literal.text);
      else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const [name] = node.arguments;
        if (name && ts.isStringLiteralLike(name)) importing(name.text);
        else at("importerer en fil som ikke er skrevet rett i koden");
      } else if (ts.isIdentifier(node) && FORBIDDEN.includes(node.text)) at(`bruker ${node.text}`);
      // pluginSettings og pushToTeam tar navnet fra pluginen selv: bare dens eget, skrevet ut, så den ikke leser
      // innstillingene til en annen eller sender varsler som en annen
      else if (ts.isIdentifier(node) && node.text in OWN_NAME && !ts.isImportSpecifier(node.parent)) {
        const callee = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node ? node.parent : node;
        const call = callee.parent;
        const allowed = OWN_NAME[node.text](manifest);
        const [first] = ts.isCallExpression(call) && call.expression === callee ? call.arguments : [];
        if (!first || !ts.isStringLiteralLike(first) || !allowed.includes(first.text)) at(`${node.text} må kalles med ${allowed.map((x) => `"${x}"`).join(" eller ") || "et varsel fra manifestet"}`);
      }
      // sql`…` og pgSchema fra drizzle-orm, også som d.sql: SQL som tekst når alle tabellene
      else if (ts.isIdentifier(node) && NO_RAW.includes(node.text)) at(`bruker ${node.text}, som kan nå andre tabeller enn tilleggets egne`);
      else if (ts.isPrivateIdentifier(node) && FORBIDDEN.includes(node.text.slice(1))) at(`bruker ${node.text}`);
      else if (ts.isElementAccessExpression(node)) {
        const key = node.argumentExpression;
        // window["fetch"] og lignende
        if (ts.isStringLiteralLike(key) && FORBIDDEN.includes(key.text)) at(`bruker ${key.text}`);
        // x[navn]: navnet kan settes sammen til «constructor» mens koden kjører. Tall og faste tekster går; ellers Map, .at() eller .find().
        else if (!ts.isStringLiteralLike(key) && !ts.isNumericLiteral(key) && !(ts.isPrefixUnaryExpression(key) && ts.isNumericLiteral(key.operand))) at("slår opp med et navn som lages mens koden kjører (x[y])");
      } else if (ts.isMetaProperty(node)) at("bruker import.meta");
      else if (node.kind === ts.SyntaxKind.WithStatement) at("bruker with");
      else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        // setTimeout("kode") kjører teksten som kode i nettleseren
        if ((name === "setTimeout" || name === "setInterval") && node.arguments[0] && !ts.isArrowFunction(node.arguments[0]) && !ts.isFunctionExpression(node.arguments[0])) at(`${name} med noe annet enn en funksjon`);
        if (NAMED.includes(name)) {
          const [first] = node.arguments;
          if (!first || !ts.isStringLiteralLike(first) || !first.text.startsWith(`${manifest.id}_`)) at(`${name} må ha et navn som begynner med ${manifest.id}_`);
        }
      }
      ts.forEachChild(node, visit);
    };
    const kind = /\.(tsx|jsx)$/.test(file) ? ts.ScriptKind.TSX : /\.(jsx?|mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind));
  }

  const declared = manifest.access ?? [];
  for (const a of used) if (!declared.includes(a)) problems.push(`Bruker ${SDK}/${ACCESS[a].entry} uten tilgangen ${a} i manifestet`);
  for (const a of declared) if (!used.has(a) && !(a === "data" && manifest.migrations)) problems.push(`Ber om tilgangen ${a} uten å bruke den`);
  return [...new Set(problems)];
}

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/**
 * En migrering kjøres som den er i bedriftens database, så hver setning må bare lage, endre eller fjerne tilleggets
 * egne tabeller og indekser (<id>_…), og bare peke på dem. Det drizzle-kit lager for egne tabeller, går gjennom.
 */
export function sqlProblems(id: string, source: string): string[] {
  const own = `"?${id}_[a-z0-9_]*"?`;
  const name = `(?:"public"\\.)?${own}`;
  const allowed = [
    new RegExp(`^CREATE TABLE (IF NOT EXISTS )?${name} \\(`, "i"),
    new RegExp(`^CREATE (UNIQUE )?INDEX (IF NOT EXISTS )?${own} ON ${name} `, "i"),
    new RegExp(`^ALTER TABLE ${name} `, "i"),
    new RegExp(`^DROP (TABLE|INDEX) (IF EXISTS )?${name}( CASCADE)?$`, "i"),
  ];
  const problems: string[] = [];
  const statements = source
    .replace(/--> statement-breakpoint/g, ";")
    .replace(/--[^\n]*/g, "")
    .split(";")
    .map((x) => x.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  for (const st of statements) {
    if (!allowed.some((r) => r.test(st))) problems.push(`SQL som ikke bare gjelder tilleggets egne tabeller: ${st.slice(0, 60)}`);
    // Andre tabeller i en setning om egne: REFERENCES til kjernen, eller et annet skjema
    for (const m of st.matchAll(/REFERENCES ((?:"?\w+"?\.)?"?\w+"?)/gi)) if (!new RegExp(`^${name}$`, "i").test(m[1])) problems.push(`SQL peker på ${m[1]}`);
    if (/"(?!public")\w+"\s*\.\s*"/.test(st)) problems.push(`SQL bruker et annet skjema: ${st.slice(0, 60)}`);
  }
  return problems;
}
