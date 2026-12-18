// Applies the migrations in ./drizzle to every business's own database (its DATABASE_URL in the
// register), and those in ./drizzle-journal to its journal database (JOURNAL_DATABASE_URL), when it
// has one. Then the own migrations of the plugins the business has on (src/plugins/<id>/drizzle,
// docs/plugins.md fase 5). Reads PLATFORM_DATABASE_URL and PLATFORM_SECRET_KEY from .env.local (the local
// register), or from .env.platform.local with `npm run migrate:prod` (production).
//
//   npm run migrate                  every active business, locally
//   npm run migrate:prod             every active business in production
//   npm run migrate:prod -- linde    only these businesses (also paused ones)
//
// The businesses' databases are production, so migrations must be safe for the code that is
// running (add columns and tables; remove things only after the code has stopped using them).
// Connection strings are never printed, only the host.

import { eq, inArray } from "drizzle-orm";
import { tenants } from "@/db/platform-schema";
import { platformDb } from "@/lib/tenant/registry";
import { getSecret } from "@/lib/tenant/secrets";
import { migrateDatabase, migratePlugins } from "@/lib/tenant/migrate";
import type { TenantModules } from "@/lib/tenant/types";

try {
  process.loadEnvFile(process.env.PLATFORM_ENV_FILE || ".env.local");
} catch {}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "(ugyldig adresse)";
  }
};

async function main() {
  const only = process.argv.slice(2);
  const rows = await platformDb()
    .select({ id: tenants.id, status: tenants.status, modules: tenants.modules })
    .from(tenants)
    .where(only.length ? inArray(tenants.id, only) : eq(tenants.status, "active"))
    .orderBy(tenants.id);
  const missing = only.filter((id) => !rows.some((r) => r.id === id));
  if (missing.length) throw new Error(`Finnes ikke i registeret: ${missing.join(", ")}`);

  let failed = 0;
  const run = async (id: string, label: string, url: string, folder: "./drizzle" | "./drizzle-journal") => {
    try {
      const count = await migrateDatabase(url, folder);
      console.log(`${id}${label} (${hostOf(url)}): ferdig, ${count} migreringer`);
    } catch (error) {
      failed++;
      console.error(`${id}${label} (${hostOf(url)}): feilet`, error instanceof Error ? error.message : error);
    }
  };
  for (const { id, modules } of rows) {
    const url = await getSecret(id, "DATABASE_URL");
    if (!url) {
      console.log(`${id}: ingen DATABASE_URL, hoppet over`);
      continue;
    }
    await run(id, "", url, "./drizzle");
    try {
      const done = await migratePlugins(url, modules as TenantModules);
      for (const [plugin, count] of Object.entries(done)) console.log(`${id} ${plugin} (${hostOf(url)}): ferdig, ${count} migreringer`);
    } catch (error) {
      failed++;
      console.error(`${id} plugins (${hostOf(url)}): feilet`, error instanceof Error ? error.message : error);
    }
    const journalUrl = await getSecret(id, "JOURNAL_DATABASE_URL");
    if (journalUrl) {
      if (journalUrl === url) {
        failed++;
        console.error(`${id} journal: JOURNAL_DATABASE_URL er den samme som DATABASE_URL, hoppet over`);
        continue;
      }
      await run(id, " journal", journalUrl, "./drizzle-journal");
    }
  }
  if (failed) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
