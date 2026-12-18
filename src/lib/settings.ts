import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Small values the app keeps for itself (table app_settings)

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await getDb().select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await getDb()
    .insert(schema.appSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value, updatedAt: new Date() } });
}
