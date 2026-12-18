import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { MIGRATING_PLUGINS, type PluginId } from "@/plugins/registry";
import { moduleOn } from "./modules";
import type { TenantModules } from "./types";

// Applies a folder of Drizzle migrations to one database, and returns how many have been applied
// in all. Used by scripts/migrate-all.ts (every business) and by the automatic setup of a new
// business (src/lib/tenant/provision.ts). A database that was just made may need a few seconds to
// start, so the first connection can be tried again (waitMs).
//
// A plugin with its own migrations (docs/plugins.md, fase 5: `migrations: true` in its manifest) has them in
// src/plugins/<id>/drizzle/, counted in their own table (drizzle.__drizzle_migrations_<id>) so they never mix
// with the core's. They run only for a business that has the plugin on: in migrate-all, when a business is set
// up, and when the plugin is switched on (migratePlugins). The tables that existed before fase 5 keep their
// migrations in ./drizzle.

export type MigrationFolder = "./drizzle" | "./drizzle-journal" | `./src/plugins/${string}/drizzle`;

export async function migrateDatabase(url: string, folder: MigrationFolder, { waitMs = 0, table = "__drizzle_migrations" } = {}): Promise<number> {
  const until = Date.now() + waitMs;
  for (let attempt = 0; ; attempt++) {
    const pool = new Pool({ connectionString: url, max: 1 });
    try {
      await migrate(drizzle(pool), { migrationsFolder: folder, migrationsTable: table, migrationsSchema: "drizzle" });
      const { rows } = await pool.query<{ count: string }>(`select count(*) from drizzle."${table}"`);
      return Number(rows[0].count);
    } catch (error) {
      const code = (error as { code?: string }).code;
      const starting = code === "ECONNREFUSED" || code === "57P03" || code === "ENOTFOUND" || /starting up|timeout/i.test(String(error));
      if (!starting || Date.now() > until) throw error;
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** attempt, 5000)));
    } finally {
      await pool.end().catch(() => {});
    }
  }
}

/** booking → booking, giftCards → gift_cards: the prefix of a plugin's own tables and of its migrations table */
export const pluginSlug = (id: string) => id.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export const pluginMigrations = (id: string) => ({
  folder: `./src/plugins/${id}/drizzle` as const,
  table: `__drizzle_migrations_${pluginSlug(id)}`,
});

/** The plugins with their own migrations that are on in these modules (only: just these, such as the ones switched on now) */
export const pluginsToMigrate = (modules: TenantModules, only?: readonly string[]): PluginId[] =>
  MIGRATING_PLUGINS.filter((id) => (!only || only.includes(id)) && moduleOn(modules, id));

/**
 * Applies the own migrations of the plugins that are on, and returns how many each has applied in all. Safe to
 * run again: what has been applied is skipped. Throws at the first that fails, so a plugin is not switched on
 * without its tables.
 */
export async function migratePlugins(
  url: string,
  modules: TenantModules,
  opts: { only?: readonly string[]; waitMs?: number } = {},
): Promise<Partial<Record<PluginId, number>>> {
  const done: Partial<Record<PluginId, number>> = {};
  for (const id of pluginsToMigrate(modules, opts.only)) {
    const { folder, table } = pluginMigrations(id);
    done[id] = await migrateDatabase(url, folder, { waitMs: opts.waitMs, table });
  }
  return done;
}
