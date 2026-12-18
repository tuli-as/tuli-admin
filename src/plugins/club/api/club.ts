import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";

// Customer club membership, tied to the customer account.

export type ClubMember = typeof schema.clubMembers.$inferSelect;

/**
 * The active membership, or null. Someone who signed up for the newsletter / club on the old
 * Shopify store becomes a member the first time they have an account here (unless they have
 * left the club here since).
 */
export async function getMembership(user: { id: string; email: string; name: string }): Promise<ClubMember | null> {
  if (!hasDatabase()) return null;
  const db = getDb();
  const [row] = await db.select().from(schema.clubMembers).where(eq(schema.clubMembers.userId, user.id));
  if (row) return row.leftAt ? null : row;

  const [legacy] = await db
    .select({ acceptsMarketing: schema.legacyCustomers.acceptsMarketing })
    .from(schema.legacyCustomers)
    .where(eq(schema.legacyCustomers.email, user.email.toLowerCase()));
  if (!legacy?.acceptsMarketing) return null;
  await joinClub(user, "shopify");
  const [joined] = await db.select().from(schema.clubMembers).where(eq(schema.clubMembers.userId, user.id));
  return joined ?? null;
}

/** Whether the user is an active member now (no side effects, unlike getMembership) */
export async function isClubMember(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ userId: schema.clubMembers.userId })
    .from(schema.clubMembers)
    .where(and(eq(schema.clubMembers.userId, userId), isNull(schema.clubMembers.leftAt)));
  return Boolean(row);
}

/** Joins the club. `smsPhone` (normalized) also gives the separate yes to offers by SMS. */
export async function joinClub(user: { id: string; email: string; name: string }, source: string, smsPhone?: string | null) {
  const now = new Date();
  const sms = smsPhone ? { phone: smsPhone, smsConsentAt: now } : {};
  await getDb()
    .insert(schema.clubMembers)
    .values({ userId: user.id, email: user.email.toLowerCase(), name: user.name, source, joinedAt: now, ...sms })
    .onConflictDoUpdate({
      target: schema.clubMembers.userId,
      // Rejoining starts a new membership; an active one is left as it is
      set: {
        email: user.email.toLowerCase(),
        name: user.name,
        source: sql`case when ${schema.clubMembers.leftAt} is null then ${schema.clubMembers.source} else ${source} end`,
        joinedAt: sql`case when ${schema.clubMembers.leftAt} is null then ${schema.clubMembers.joinedAt} else ${now} end`,
        leftAt: null,
        ...sms,
      },
    });
}

/** Yes (with a number) or no to offers by SMS, for an active member */
export async function setSmsConsent(userId: string, phone: string | null) {
  await getDb()
    .update(schema.clubMembers)
    .set(phone ? { phone, smsConsentAt: new Date() } : { smsConsentAt: null })
    .where(eq(schema.clubMembers.userId, userId));
}

export async function leaveClub(userId: string) {
  // Leaving the club also ends offers by SMS
  await getDb().update(schema.clubMembers).set({ leftAt: new Date(), smsConsentAt: null }).where(eq(schema.clubMembers.userId, userId));
}

/** Active members, newest first */
export async function listMembers(): Promise<ClubMember[]> {
  return getDb()
    .select()
    .from(schema.clubMembers)
    .where(isNull(schema.clubMembers.leftAt))
    .orderBy(desc(schema.clubMembers.joinedAt));
}

/** Neon Auth user id for an e-mail (used right after sign-up) */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const { rows } = await getDb().execute<{ id: string }>(
    sql`select id from neon_auth."user" where lower(email) = ${email.toLowerCase()} limit 1`
  );
  return rows[0]?.id ?? null;
}
