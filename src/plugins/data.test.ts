import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";
import * as coreSchema from "@/db/core-schema";
import { MIGRATING_PLUGINS, PLUGIN_TABLES, PLUGINS } from "./registry";

// Fase 5 i docs/plugins.md: hver tabell i bedriftens database har én eier, kjernen eller én plugin. Tabellene
// beholdt navnene og migreringene sine, så databasen er den samme; bare stedet i koden er nytt.

const tablesIn = (mod: Record<string, unknown>) =>
  Object.values(mod)
    .filter((v): v is PgTable => is(v, PgTable))
    .map((t) => getTableConfig(t).name)
    .sort();

describe("tabellene og eierne deres", () => {
  it("gir hver tabell nøyaktig én eier", () => {
    const owners = new Map<string, string[]>();
    const add = (table: string, owner: string) => owners.set(table, [...(owners.get(table) ?? []), owner]);
    for (const t of tablesIn(coreSchema)) add(t, "kjernen");
    for (const [id, tables] of Object.entries(PLUGIN_TABLES)) for (const t of tables ?? []) add(t, id);
    expect([...owners.keys()].sort()).toEqual(tablesIn(schema));
    expect([...owners].filter(([, o]) => o.length > 1)).toEqual([]);
  });

  it("har tabellene til hver plugin i dens egen schema.ts", async () => {
    for (const p of PLUGINS) {
      const file = `src/plugins/${p.id}/schema.ts`;
      if (!existsSync(file)) continue;
      const own = tablesIn(await import(`./${p.id}/schema.ts`));
      expect(own, p.id).toEqual([...(PLUGIN_TABLES[p.id] ?? [])].sort());
    }
  });
});

describe("pluginenes egne migreringer", () => {
  const slug = (id: string) => id.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

  it("har mappen med migreringer bare når manifestet sier migrations", () => {
    for (const p of PLUGINS) {
      expect(existsSync(`src/plugins/${p.id}/drizzle/meta/_journal.json`), p.id).toBe(MIGRATING_PLUGINS.includes(p.id));
    }
  });

  it("gir de nye tabellene pluginens prefiks, og aldri navnet på en tabell som finnes", async () => {
    const existing = new Set(tablesIn(schema));
    for (const id of MIGRATING_PLUGINS) {
      const own = tablesIn(await import(`./${id}/drizzle/schema.ts`));
      for (const t of own) {
        expect(t.startsWith(`${slug(id)}_`), `${id}: ${t}`).toBe(true);
        expect(existing.has(t), `${id}: ${t}`).toBe(false);
      }
    }
  });
});
