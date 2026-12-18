import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getStripe, isStripeConfigured } from "@/lib/stripe/config";

// Stripe's fee per payment, for the MVA report. Stripe only knows it once the payment has a
// balance transaction, so it is fetched when the report is opened and then kept on the order
// or gift card (stripeFeeOre). Vipps fees are not in their API; they stay in the Vipps portal.

/** The fee in øre, or null when Stripe has none (yet) */
export async function fetchStripeFeeOre(paymentIntentId: string): Promise<number | null> {
  const intent = await (await getStripe()).paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
  const charge = intent.latest_charge;
  const balance = charge && typeof charge !== "string" ? charge.balance_transaction : null;
  return balance && typeof balance !== "string" ? balance.fee : null;
}

type Missing = { table: "orders" | "giftCards"; id: number; paymentIntentId: string };

/**
 * Fetches and saves the fees that are not stored yet. Returns them by payment intent id.
 * A payment Stripe cannot answer for is left out, so the report still opens.
 */
export async function fillStripeFees(missing: Missing[], limit = 150): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  if (!(await isStripeConfigured()) || missing.length === 0) return found;
  const queue = missing.slice(0, limit);
  const db = getDb();
  // A few at a time, well under Stripe's rate limit
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        const fee = await fetchStripeFeeOre(item.paymentIntentId);
        if (fee == null) continue;
        found.set(item.paymentIntentId, fee);
        if (item.table === "orders") {
          await db.update(schema.orders).set({ stripeFeeOre: fee }).where(eq(schema.orders.id, item.id));
        } else {
          await db.update(schema.giftCards).set({ stripeFeeOre: fee }).where(eq(schema.giftCards.id, item.id));
        }
      } catch (error) {
        console.error("[stripe-fees] could not fetch fee", { ...item, error: String(error) });
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return found;
}
