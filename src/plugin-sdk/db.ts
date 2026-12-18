import "server-only";
import { is, Subquery, Table } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";

// Tilgangen «data»: bedriftens database, for pluginens egne tabeller (src/plugins/<id>/drizzle/schema.ts, med
// prefikset <id>_, og `migrations: true` i manifestet). Tabellene til kjernen og andre plugins er ikke med her.
// Sjekken i src/plugins/sdk-check.ts stopper tabeller med andre navn og SQL som tekst før pluginen tas inn, og her
// stoppes spørringer mot kjernens tabeller (admin_users, orders …) og andre skjemaer (neon_auth) også mens den kjører
// (sikkerhetsgjennomgangen 2026-12-16). Spørringene kjøres fortsatt med bedriftens egen tilkobling, så en plugin fra
// andre leses i gjennomgangen før den tas inn (docs/plugins.md, «Krav som gjelder hele veien»).

type Db = ReturnType<typeof getDb>;

let core: Set<string> | null = null;
/** Navnene på kjernens tabeller, fra skjemaet */
function coreTables(): Set<string> {
  core ??= new Set(Object.values(schema).flatMap((t) => (is(t, Table) ? [getTableConfig(t as PgTable).name] : [])));
  return core;
}

/** Kaster når spørringen gjelder noe annet enn en tabell som er pluginens egen */
export function assertOwnTable(t: unknown): void {
  // En underspørring er laget med db() her, så tabellene i den er sjekket
  if (is(t, Subquery)) return;
  if (!is(t, Table)) throw new Error("En plugin spør bare mot sine egne tabeller (ikke SQL som tekst)");
  const { name, schema: inSchema } = getTableConfig(t as PgTable);
  if ((inSchema && inSchema !== "public") || coreTables().has(name)) throw new Error(`En plugin kan ikke bruke tabellen ${inSchema ? `${inSchema}.` : ""}${name}`);
}

const JOINS = ["leftJoin", "rightJoin", "innerJoin", "fullJoin"] as const;
type Builder = Record<string, unknown>;

const done = new WeakSet<object>();

/** from() og koblingene i en spørring sjekker tabellen før den brukes */
function guarded<T>(b: T): T {
  const q = b as Builder;
  if (!q || typeof q !== "object" || done.has(q)) return b;
  done.add(q);
  for (const m of ["from", ...JOINS, "set"]) {
    const real = q[m];
    if (typeof real !== "function") continue;
    q[m] = (t: unknown, ...rest: unknown[]) => {
      // set() i en oppdatering tar verdiene; from() og koblingene etter den sjekkes
      if (m !== "set") assertOwnTable(t);
      return guarded((real as (...a: unknown[]) => unknown).call(q, t, ...rest));
    };
  }
  return b;
}

/** Databasen til bedriften siden eller handlingen gjelder, for pluginens egne tabeller. Transaksjoner støttes ikke. */
export const db = (): Pick<Db, "select" | "selectDistinct" | "insert" | "update" | "delete"> => {
  const d = getDb();
  return {
    select: ((...a: Parameters<Db["select"]>) => guarded(d.select(...a))) as Db["select"],
    selectDistinct: ((...a: Parameters<Db["selectDistinct"]>) => guarded(d.selectDistinct(...a))) as Db["selectDistinct"],
    insert: ((t: PgTable) => (assertOwnTable(t), d.insert(t))) as Db["insert"],
    update: ((t: PgTable) => (assertOwnTable(t), guarded(d.update(t)))) as Db["update"],
    delete: ((t: PgTable) => (assertOwnTable(t), d.delete(t))) as Db["delete"],
  };
};
