import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { listActiveTenants } from "./registry";
import { isPrebuilt, MAX_PREBUILT } from "./prebuild-rules";
import { runWithTenant } from "./scope";

/** The ids for generateStaticParams. A business whose database does not answer is left out, so it cannot stop everyone's deploy. */
export async function listPrebuiltTenants(): Promise<string[]> {
  const tenants = (await listActiveTenants()).filter(isPrebuilt).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const answers = await Promise.all(
    tenants.slice(0, MAX_PREBUILT).map(({ id }) =>
      runWithTenant(id, async () => getDb().execute(sql`select 1`)).then(
        () => id,
        () => {
          console.warn(`[prebuild] ${id}: databasen svarer ikke, så sidene lages ved første besøk`);
          return null;
        }
      )
    )
  );
  return answers.filter((id) => id !== null);
}

/** An address no page has: answered with the business's own 404 page */
const NONE = "_ingen";

/**
 * A business's slugs for a page's generateStaticParams. Never an empty list: when one business has none, Next builds
 * none of the other businesses' pages at that address ahead of time either. What cannot be read is made on the first visit.
 */
export async function staticSlugs(tenantId: string, load: () => Promise<string[]>): Promise<string[]> {
  const slugs = await runWithTenant(tenantId, load).catch(() => []);
  return slugs.length ? slugs : [NONE];
}
