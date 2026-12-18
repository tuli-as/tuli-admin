import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OPERATIONS } from "@/lib/api/operations";
import { availableFor, grantableScopes, SCOPES } from "@/lib/api/scopes";
import { areasFor, GIVEN_ROLES } from "@/lib/auth/roles";
import type { TenantModules } from "@/lib/tenant/types";
import type { PluginScope } from "./define";
import { PLUGINS } from "./registry";

// Fase 6 i docs/plugins.md, MCP: verktøyene en AI-assistent ser hos en bedrift, og tilgangene en nøkkel kan få, skal
// være nøyaktig som før de ble lest fra pluginene: samme navn, tekster, felter, rekkefølge og regler. Testen ble
// skrevet og kjørt mot den gamle koden (operations.ts og scopes.ts før endringen). verktoy.golden.json lages på nytt
// bare med `SKRIV_FASIT=1 npx vitest run src/plugins/verktoy.test.ts`, og bare når en endring er ment.

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({}));

const FASIT = new URL("./verktoy.golden.json", import.meta.url).pathname;

const tools = OPERATIONS.map((o) => ({
  name: o.name,
  title: o.title,
  description: o.description,
  scope: o.scope,
  modules: [...(o.modules ?? [])],
  notInHealth: Boolean(o.notInHealth),
  changes: o.changes,
  destructive: Boolean(o.destructive),
  input: z.toJSONSchema(z.object(o.input)),
}));
const scopes = SCOPES.map((s) => ({ id: s.id, area: s.area, label: s.label, modules: [...s.modules], notInHealth: "notInHealth" in s && Boolean(s.notInHealth) }));

// Hva hver rolle kan gi en nøkkel, og hvilke verktøy den nøkkelen får, for alle blandinger av funksjonene
const MODULES = ["booking", "shop", "giftCards", "courses"] as const;
const mixes = Array.from({ length: 2 ** MODULES.length }, (_, n) => MODULES.filter((_, i) => n & (1 << i)));
const cases = Object.fromEntries(
  ["eier", ...GIVEN_ROLES.map((r) => r.id)].flatMap((role) =>
    mixes.flatMap((mix) =>
      [false, true].map((health) => {
        const modules = Object.fromEntries(mix.map((m) => [m, true])) as TenantModules;
        const given = grantableScopes({ areas: areasFor(role as "eier"), modules, health });
        return [`${role} ${mix.join("+") || "ingen"}${health ? " helse" : ""}`, { given, tools: availableFor(OPERATIONS, given, { modules, health }).map((o) => o.name) }];
      })
    )
  )
);

const now = JSON.parse(JSON.stringify({ tools, scopes, cases }));
if (process.env.SKRIV_FASIT) writeFileSync(FASIT, `${JSON.stringify(now, null, 1)}\n`);
const before = JSON.parse(readFileSync(FASIT, "utf8"));

describe("verktøyene for AI-assistenter", () => {
  it("er de samme, med de samme tekstene og feltene, i samme rekkefølge", () => {
    expect(now.tools).toEqual(before.tools);
  });
  it("har de samme tilgangene", () => {
    expect(now.scopes).toEqual(before.scopes);
  });
  it(`gis etter de samme reglene (${Object.keys(cases).length} tilfeller)`, () => {
    expect(now.cases).toEqual(before.cases);
  });
});

describe("tilgangene i manifestene", () => {
  const declared = PLUGINS.flatMap((p) => ("scopes" in p ? (p.scopes as readonly PluginScope[]).map((scope) => ({ plugin: p.id as string, scope })) : []));

  it("er aldri for innstillingene, tilgangene eller abonnementet", () => {
    expect(SCOPES.filter((s) => ["innstillinger", "tilganger", "abonnement"].includes(s.area))).toEqual([]);
  });
  it("sier det samme når to plugins deler en", () => {
    for (const { scope } of declared) for (const other of declared.filter((d) => d.scope.id === scope.id)) expect(other.scope).toEqual(scope);
  });
  it("har hver sin plass i listen", () => {
    expect(new Set(SCOPES.map((s) => s.order)).size).toBe(SCOPES.length);
  });
});
