import "server-only";
import { and, eq, gt, isNotNull, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getMembership } from "@/plugins/club/api/club";
import type { CustomerUser as Customer } from "@/lib/auth/customer";
import type { AppliedDiscount } from "../shared/discount-amount";

// Discount codes (Admin → Rabattkoder). Checked when typed in the cart and again at checkout.

export type DiscountCode = typeof schema.discountCodes.$inferSelect;

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "").slice(0, 40);

/** Paid orders (not cancelled) that used a code */
export async function redemptions(code: string): Promise<number> {
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orders)
    .where(and(eq(schema.orders.discountCode, code), isNotNull(schema.orders.paidAt), ne(schema.orders.status, "cancelled")));
  return n;
}

/**
 * How long an unpaid checkout holds a use of a code: the payment page closes after 31 minutes
 * (src/lib/stripe/checkout.ts), so a checkout older than that cannot be paid any more.
 */
export const DISCOUNT_HOLD_MINUTES = 31;

/** Paid orders and checkouts still open (not cancelled) that use a code: what counts against its limit */
export async function usesHeld(code: string, now = new Date()): Promise<number> {
  const o = schema.orders;
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(o)
    .where(
      and(
        eq(o.discountCode, code),
        ne(o.status, "cancelled"),
        or(isNotNull(o.paidAt), and(eq(o.status, "pending"), gt(o.createdAt, new Date(now.getTime() - DISCOUNT_HOLD_MINUTES * 60_000))))
      )
    );
  return n;
}

/**
 * After the order is made (security review 2026-12-16, finding 17): whether the code still has room for it,
 * counting this order, the other checkouts still open and the paid orders. Checked after the order is in the
 * database, so two customers at the last use cannot both get it; at the very same moment both may be refused,
 * and trying again works.
 */
export async function discountHasRoom(code: string): Promise<boolean> {
  const [d] = await getDb().select({ max: schema.discountCodes.maxRedemptions }).from(schema.discountCodes).where(eq(schema.discountCodes.code, code));
  if (!d || d.max == null) return true;
  return (await usesHeld(code)) <= d.max;
}

async function hasPaidOrder(customer: Customer): Promise<boolean> {
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.orders)
    .where(
      and(
        isNotNull(schema.orders.paidAt),
        ne(schema.orders.status, "cancelled"),
        or(eq(schema.orders.customerId, customer.id), sql`lower(${schema.orders.email}) = ${customer.email.toLowerCase()}`)
      )
    );
  return n > 0;
}

/** Can this code be used for this cart now? The reason in words for the customer when not. */
export async function checkDiscount(
  rawCode: string,
  subtotalOre: number,
  customer: Customer | null
): Promise<{ discount: AppliedDiscount } | { error: string }> {
  const code = normalizeCode(rawCode);
  if (!code) return { error: "Skriv inn en rabattkode." };
  const [d] = await getDb().select().from(schema.discountCodes).where(eq(schema.discountCodes.code, code));
  const now = new Date();
  if (!d || !d.active || (d.startsAt && d.startsAt > now)) return { error: "Fant ikke rabattkoden. Sjekk at den er skrevet riktig." };
  if (d.endsAt && d.endsAt <= now) return { error: "Denne rabattkoden har gått ut." };
  if (subtotalOre < d.minSubtotalOre) return { error: `Rabattkoden gjelder ved kjøp over ${Math.round(d.minSubtotalOre / 100)} kr.` };
  // Checkouts still open count too, so the last use is not promised to two (finding 17)
  if (d.maxRedemptions != null && (await usesHeld(code, now)) >= d.maxRedemptions) return { error: "Denne rabattkoden er brukt opp." };
  if (d.membersOnly || d.firstOrderOnly) {
    if (!customer) {
      return { error: d.membersOnly ? "Rabattkoden er for medlemmer. Logg inn for å bruke den." : "Logg inn for å bruke rabattkoden." };
    }
    if (d.membersOnly && !(await getMembership(customer))) return { error: "Rabattkoden er for medlemmer i kundeklubben." };
    if (d.firstOrderOnly && (await hasPaidOrder(customer))) return { error: "Rabattkoden gjelder bare første bestilling." };
  }
  return { discount: { code: d.code, percentOff: d.percentOff, amountOffOre: d.amountOffOre, minSubtotalOre: d.minSubtotalOre } };
}
