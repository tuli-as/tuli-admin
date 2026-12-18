import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";

// The newsletter sign-ups in Admin → Kunder for a business without the customer club: the list, the CSV and
// taking someone off. Signing up, the unsubscribe links and the sending are in src/lib/newsletter.ts.

export type Subscriber = typeof schema.newsletterSubscribers.$inferSelect;

export async function unsubscribe(email: string) {
  await getDb()
    .update(schema.newsletterSubscribers)
    .set({ unsubscribedAt: new Date() })
    .where(and(eq(schema.newsletterSubscribers.email, email.trim().toLowerCase()), isNull(schema.newsletterSubscribers.unsubscribedAt)));
}

/** Everyone, newest first (also those who have unsubscribed) */
export async function listSubscribers(): Promise<Subscriber[]> {
  return getDb().select().from(schema.newsletterSubscribers).orderBy(desc(schema.newsletterSubscribers.subscribedAt));
}
