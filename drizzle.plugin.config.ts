import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// A plugin's own migrations (docs/plugins.md, fase 5): the new tables of one plugin, in
// src/plugins/<id>/drizzle/schema.ts with the prefix <id>_ (giftCards → gift_cards_), and the SQL beside
// them. The plugin's manifest has `migrations: true`, and src/lib/tenant/migrate.ts applies them to the
// businesses that have the plugin on. The tables from before fase 5 stay in drizzle.config.ts.
//
//   PLUGIN=courses npm run db:plugin   → SQL migrations in src/plugins/courses/drizzle

const id = process.env.PLUGIN ?? "";
if (!/^[a-z][a-zA-Z]*$/.test(id) || !existsSync(`./src/plugins/${id}/plugin.ts`)) {
  throw new Error("Skriv hvilken plugin: PLUGIN=<id> npm run db:plugin (id-en i manifestet, f.eks. courses)");
}
const slug = id.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export default defineConfig({
  schema: `./src/plugins/${id}/drizzle/schema.ts`,
  out: `./src/plugins/${id}/drizzle`,
  dialect: "postgresql",
  // Only the plugin's own tables, and its own count of migrations (the same as migratePlugins uses)
  tablesFilter: [`${slug}_*`],
  migrations: { table: `__drizzle_migrations_${slug}`, schema: "drizzle" },
});
