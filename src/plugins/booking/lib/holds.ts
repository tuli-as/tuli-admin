import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * Times one customer may hold at once while paying (security review 2026-12-16, finding 17): without it, one
 * customer could hold every free time, 40 minutes at a time. Two, so a second time can be booked while the
 * first payment is still open.
 */
export const MAX_HOLDS_PER_CUSTOMER = 2;

/** The customer's times waiting for payment that still hold their time */
export async function holdsOf(userId: string): Promise<number> {
  const b = schema.bookings;
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(b)
    .where(and(eq(b.customerUserId, userId), eq(b.status, "held"), gt(b.holdExpiresAt, new Date())));
  return n;
}
