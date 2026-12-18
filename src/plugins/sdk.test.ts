import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { areaForPath } from "@/lib/auth/roles";
import { ACCESS, OPEN_ENTRIES, SDK_VERSION } from "./access";
import type { PluginManifest } from "./define";
import { OPEN_ROUTES, ownOpenRoute, PLUGIN_ACCESS, PLUGINS } from "./registry";
import { PACKAGES, sdkProblems, sqlProblems } from "./sdk-check";

// Fase 6 i docs/plugins.md: en plugin laget med @tuli/plugin-sdk bruker bare den, og ber om nøyaktig de tilgangene den
// bruker. Alle plugins med `sdk` i manifestet sjekkes her, så en som bryter det, stopper før den kan slås sammen.

const all = PLUGINS as readonly PluginManifest[];
const filesOf = (dir: string) =>
  Object.fromEntries(
    (readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => !statSync(`${dir}/${f}`).isDirectory())
      .map((f) => [f, readFileSync(`${dir}/${f}`, "utf8")])
  );

describe("pluginene laget med SDK-en", () => {
  it("bruker bare SDK-en, med tilgangene i manifestet", () => {
    for (const p of all.filter((x) => x.sdk)) expect(sdkProblems(p, filesOf(`src/plugins/${p.id}`)), p.id).toEqual([]);
  });

  it("har området sitt på alle sidene i admin, og egne adresser", () => {
    const routes = all.flatMap((p) => (p.routes ?? []).map((r) => ({ id: p.id, r })));
    expect(routes.filter((a, i) => routes.findIndex((b) => b.r === a.r) !== i)).toEqual([]);
    for (const p of all.filter((x) => x.sdk)) for (const r of p.routes ?? []) if (r.startsWith("/admin/")) expect(areaForPath(r), r).toBe(p.area);
  });

  it("er de eneste som viser «Laget av» på Funksjoner", () => {
    expect(Object.keys(PLUGIN_ACCESS)).toEqual(all.filter((p) => p.sdk).map((p) => p.id));
    expect(all.filter((p) => !p.sdk && (p.access || p.publisher)).map((p) => p.id)).toEqual([]);
  });
});

describe("eksemplene og veiledningen", () => {
  it("følger selv reglene (examples/)", async () => {
    // The open copy has a LICENSE file next to the plugins and SDK files
    for (const id of readdirSync("examples").filter((f) => f !== "LICENSE")) {
      const manifest = (await import(`../../examples/${id}/plugin.ts`)).default as PluginManifest;
      expect(manifest.id).toBe(id);
      expect(sdkProblems(manifest, filesOf(`examples/${id}`)), id).toEqual([]);
    }
  });

  it("nevner alle tilgangene, delene og pakkene som finnes (docs/creating-a-plugin.md)", () => {
    const guide = readFileSync("docs/creating-a-plugin.md", "utf8");
    for (const [access, { entry, label }] of Object.entries(ACCESS)) expect(guide).toContain(`| \`${access}\` | \`${entry}\` | ${label} |`);
    for (const entry of OPEN_ENTRIES) expect(guide).toContain(`@tuli/plugin-sdk/${entry}`);
    for (const name of PACKAGES) expect(guide).toContain(`\`${name}\``);
    expect(guide).toContain(`sdk: ${SDK_VERSION}`);
  });
});

describe("SDK-en", () => {
  it("har én fil per del, og ingen andre", () => {
    const entries = [...OPEN_ENTRIES, ...Object.values(ACCESS).map((a) => a.entry), "index"].sort();
    expect(readdirSync("src/plugin-sdk").filter((f) => f !== "LICENSE").map((f) => f.replace(/\.tsx?$/, "")).sort()).toEqual(entries);
  });

  it("gir ikke ut nøkler, registeret, kassen eller journalen", () => {
    for (const file of readdirSync("src/plugin-sdk").filter((f) => f !== "LICENSE")) {
      const source = readFileSync(`src/plugin-sdk/${file}`, "utf8");
      for (const line of source.split("\n").filter((l) => l.startsWith("export") && l.includes(" from "))) {
        expect(line, file).not.toMatch(/tenant\/(secrets|registry)|platform-keys|stripe\/config|lib\/kasse|lib\/journal|auth\/server/);
        expect(line, file).not.toMatch(/\b(getStripe|tenantSecret|getSecret|getDb|schema)\b/);
      }
    }
  });
});

describe("sjekken", () => {
  const ok: PluginManifest = { id: "prove", label: "Prøve", description: "", sdk: SDK_VERSION, publisher: "Noen AS", area: "salg" };
  const of = (code: string, manifest: Partial<PluginManifest> = {}, file = "lib/a.ts") => sdkProblems({ ...ok, ...manifest }, { [file]: code });

  it("godtar SDK-en, egne filer og pakkene som er lov", () => {
    expect(of(`import { definePlugin } from "@tuli/plugin-sdk"; import { business } from "@tuli/plugin-sdk/server"; import { eq } from "drizzle-orm"; import x from "../lib/b"; import { z } from "zod";`)).toEqual([]);
    expect(of(`import { db } from "@tuli/plugin-sdk/db"; await import("@tuli/plugin-sdk/email");`, { access: ["data", "epost"] })).toEqual([]);
  });

  it("stopper kjernen, andre plugins og andre pakker", () => {
    for (const name of ["@/db", "@/lib/tenant/secrets", "@/plugins/shop/api/orders", "../../shop/api/orders", "node:fs", "fs", "pg", "next/headers", "drizzle-orm/node-postgres", "@tuli/plugin-sdk/finnes-ikke"]) {
      expect(of(`import x from "${name}";`), name).toHaveLength(1);
      expect(of(`export * from "${name}";`), name).toHaveLength(1);
      expect(of(`const x = await import("${name}");`), name).toHaveLength(1);
      expect(of(`type X = import("${name}").X;`), name).toHaveLength(1);
    }
    expect(of(`const x = await import(name);`)).toHaveLength(1);
  });

  it("stopper det som går utenom", () => {
    for (const code of [`fetch("https://a.no")`, `window.fetch("x")`, `window["fetch"]("x")`, `process.env.STRIPE_SECRET_KEY`, `eval("1")`, `new Function("1")`, `globalThis.x`, `require("fs")`, `navigator.sendBeacon("x")`]) expect(of(code).length, code).toBeGreaterThan(0);
    expect(of(`export const A = () => <p dangerouslySetInnerHTML={{ __html: "x" }} />;`, {}, "a.tsx")).toHaveLength(1);
    expect(of(`// fetch og process i en kommentar\nconst a = "fetch";`)).toEqual([]);
  });

  it("krever at tilgangene er nøyaktig dem som brukes", () => {
    expect(of(`import { db } from "@tuli/plugin-sdk/db";`)).toEqual(["Bruker @tuli/plugin-sdk/db uten tilgangen data i manifestet"]);
    expect(of(`import { getCustomer } from "@tuli/plugin-sdk/customers";`, { access: ["kunder"] })).toHaveLength(1);
    expect(of(`import { getCustomer } from "@tuli/plugin-sdk/customers";`, { access: ["kunder"], privacy: "Navnet ditt." })).toEqual([]);
    expect(of("", { access: ["nett"] })).toEqual(["Ber om tilgangen nett uten å bruke den"]);
  });

  it("krever versjonen, hvem som laget den og området, og at eieren slår den på selv", () => {
    expect(of("", { sdk: SDK_VERSION + 1 })).toHaveLength(1);
    expect(of("", { publisher: " " })).toHaveLength(1);
    expect(of("", { area: undefined })).toHaveLength(1);
    expect(of("", { optOut: true })).toHaveLength(1);
    expect(of("", { tables: ["x"] })).toHaveLength(1);
    expect(of("", { push: [{ id: "x", label: "x", area: "salg", channel: "salg", order: 1 }] })).toHaveLength(1);
  });
});

// Sikkerhetsgjennomgangen 2026-12-16, funn 5, 6 og 10: veiene rundt sjekken som ble funnet, skal stoppes
describe("sjekken etter sikkerhetsgjennomgangen", () => {
  const ok: PluginManifest = { id: "prove", label: "Prøve", description: "", sdk: SDK_VERSION, publisher: "Noen AS", area: "salg" };
  const of = (code: string, manifest: Partial<PluginManifest> = {}, file = "lib/a.ts") => sdkProblems({ ...ok, ...manifest }, { [file]: code });

  it("bare Tulis egne plugins er uten SDK-en, så en plugin fra andre kan ikke slippe unna ved å la være å si sdk", () => {
    const TULIS_EGNE = ["shop", "giftCards", "club", "treatments", "campaigns", "blog", "pages", "newsletter", "instagram", "discountCodes", "vatReport", "booking", "kasse", "journal", "courses", "about"];
    // Den åpne kopien er uten kassen og journalen, så listen sjekkes én vei
    expect(all.filter((p) => !p.sdk && !TULIS_EGNE.includes(p.id)).map((p) => p.id)).toEqual([]);
  });

  it("leser alle filene, også JavaScript og testene", () => {
    for (const file of ["lib/a.js", "lib/a.mjs", "lib/a.cjs", "lib/a.jsx", "lib/a.test.ts", "lib/a.mts"]) expect(of(`process.env.X`, {}, file).length, file).toBeGreaterThan(0);
    expect(of(`process.env.X`, {}, "README.md")).toEqual([]);
  });

  it("stopper konstruktøren, prototypene og oppslag med navn som lages mens koden kjører", () => {
    for (const code of [
      `[].map.constructor("return 1")()`,
      `({}).constructor.constructor("x")`,
      `const k = "con" + "structor"; const f = [].map[k];`,
      `const x = obj[navn];`,
      `Reflect.get(a, "b")`,
      `new Proxy({}, {})`,
      `Object.getPrototypeOf(a)`,
      `a.__proto__`,
      `Function.prototype`,
      `self.fetch("x")`,
      `self[x]`,
      `WebAssembly.compile(b)`,
      `import.meta.url`,
      `setTimeout("alert(1)", 1)`,
      `const t = "x"; setInterval(t, 1)`,
      `module.exports = 1`,
    ]) expect(of(code).length, code).toBeGreaterThan(0);
  });

  it("godtar vanlig kode", () => {
    expect(of(`const a = [1, 2][0]; const b = list[-1]; const c = obj["navn"]; setTimeout(() => 1, 5); class K { constructor() {} }`)).toEqual([]);
  });

  it("stopper SQL som tekst og tabeller som ikke er pluginens egne", () => {
    expect(of(`import { sql } from "drizzle-orm";`).length).toBeGreaterThan(0);
    expect(of(`import * as d from "drizzle-orm"; d.sql\`select 1\`;`).length).toBeGreaterThan(0);
    expect(of(`import { pgSchema } from "drizzle-orm/pg-core"; pgSchema("neon_auth");`).length).toBeGreaterThan(0);
    expect(of(`import { pgTable, text } from "drizzle-orm/pg-core"; pgTable("admin_users", { email: text("email") });`).length).toBeGreaterThan(0);
    expect(of(`import { pgTable, text } from "drizzle-orm/pg-core"; const n = "prove_x"; pgTable(n, { a: text("a") });`).length).toBeGreaterThan(0);
    expect(of(`import { pgTable, text } from "drizzle-orm/pg-core"; pgTable("prove_hilsener", { a: text("a") });`)).toEqual([]);
  });

  it("godtar bare migreringer for pluginens egne tabeller", () => {
    expect(sqlProblems("prove", `CREATE TABLE "prove_a" ("id" serial PRIMARY KEY NOT NULL);\n--> statement-breakpoint\nCREATE INDEX "prove_a_i" ON "prove_a" USING btree ("id");`)).toEqual([]);
    expect(sqlProblems("prove", `ALTER TABLE "prove_b" ADD CONSTRAINT "prove_b_a_fk" FOREIGN KEY ("a") REFERENCES "public"."prove_a"("id") ON DELETE cascade;`)).toEqual([]);
    for (const bad of [
      `GRANT ALL ON admin_users TO public`,
      `INSERT INTO admin_users (email, role) VALUES ('a@b.no', 'eier')`,
      `CREATE TABLE "prove_a" ("id" int); DELETE FROM orders`,
      `ALTER TABLE "admin_users" ADD COLUMN x text`,
      `ALTER TABLE "prove_b" ADD CONSTRAINT x FOREIGN KEY ("u") REFERENCES "neon_auth"."user"("id")`,
      `CREATE FUNCTION prove_f() RETURNS int AS 'select 1' LANGUAGE sql`,
      `DO $$ BEGIN PERFORM 1; END $$`,
    ]) expect(sqlProblems("prove", bad).length, bad).toBeGreaterThan(0);
    expect(of(`DROP TABLE orders`, {}, "drizzle/0001_x.sql").length).toBeGreaterThan(0);
  });

  it("lar pluginSettings og pushToTeam bare bruke pluginens egne navn", () => {
    const push = [{ id: "prove", label: "x", area: "salg" as const, channel: "salg" as const, order: 1 }];
    expect(of(`import { pluginSettings } from "@tuli/plugin-sdk/server"; pluginSettings("prove").get("a");`)).toEqual([]);
    for (const code of [`pluginSettings("shop")`, `pluginSettings(id)`, `const f = pluginSettings; f("prove")`, `import * as s from "@tuli/plugin-sdk/server"; s.pluginSettings("shop")`]) expect(of(code).length, code).toBeGreaterThan(0);
    expect(of(`import { pushToTeam } from "@tuli/plugin-sdk/push"; await pushToTeam("prove", { body: "x" });`, { access: ["varsler"], push })).toEqual([]);
    expect(of(`import { pushToTeam } from "@tuli/plugin-sdk/push"; await pushToTeam("ordre", { body: "x" });`, { access: ["varsler"], push }).length).toBeGreaterThan(0);
  });

  it("lar openRoutes bare åpne pluginens egne adresser utenfor admin", () => {
    expect(of("", { routes: ["/gjestebok"], openRoutes: ["/gjestebok/avmeld"] })).toEqual([]);
    for (const r of ["/admin", "/admin/kunder", "/konto", "/nyhetsbrev"]) expect(of("", { routes: ["/gjestebok", "/admin/gjestebok"], openRoutes: [r] }), r).toHaveLength(1);
    expect(ownOpenRoute("/admin/gjestebok", ["/admin/gjestebok"])).toBe(false);
    // Tulis egne er som før
    expect(OPEN_ROUTES).toEqual(expect.arrayContaining(["/nyhetsbrev/avmeld", "/api/nyhetsbrev/avmeld"]));
  });
});
