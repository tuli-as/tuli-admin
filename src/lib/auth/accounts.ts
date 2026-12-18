import "server-only";
import { sql } from "drizzle-orm";
import { getDb, hasDatabase } from "@/db";

/** Whether the user has connected a Google account (Neon Auth table neon_auth.account) */
export async function hasGoogleAccount(userId: string): Promise<boolean> {
  if (!hasDatabase()) return false;
  const { rows } = await getDb().execute<{ n: number }>(
    sql`select count(*)::int as n from neon_auth.account where "userId" = ${userId} and "providerId" = 'google'`
  );
  return (rows[0]?.n ?? 0) > 0;
}
