import "server-only";
import Stripe from "stripe";
import { getSite, tenantSecret } from "@/lib/tenant/context";

// Stripe for the current business. Two ways:
// - Its own key (STRIPE_SECRET_KEY in the register), as those set up by Tuli.
// - Stripe Connect (fase 1, steg 8): Tuli's platform key (STRIPE_PLATFORM_SECRET_KEY, platform env)
//   acting on the business's own Stripe account (settings.stripeConnect, once onboarding is done).
//   Payments are direct charges on the business's account; Tuli's fee is application_fee_amount.
// One client per key and account for the life of the server instance.

const clients = new Map<string, Stripe>();

/** The business's Stripe account under Tuli's platform, when it is connected and ready */
async function connectedAccount(): Promise<string | null> {
  const connect = (await getSite()).stripeConnect;
  return connect?.active && connect.accountId && process.env.STRIPE_PLATFORM_SECRET_KEY ? connect.accountId : null;
}

/** Tuli's own Stripe client (platform account), for creating and linking connected accounts */
export function getPlatformStripe(): Stripe | null {
  const key = process.env.STRIPE_PLATFORM_SECRET_KEY;
  if (!key) return null;
  let client = clients.get(`platform:${key}`);
  if (!client) clients.set(`platform:${key}`, (client = new Stripe(key)));
  return client;
}

export const isStripeConnected = async () => Boolean(await connectedAccount());

/** Payment is switched on with Stripe Connect, or with the business's own STRIPE_SECRET_KEY */
export async function isStripeConfigured(): Promise<boolean> {
  return Boolean((await connectedAccount()) || (await tenantSecret("STRIPE_SECRET_KEY")));
}

export async function getStripe(): Promise<Stripe> {
  const account = await connectedAccount();
  if (account) {
    const key = process.env.STRIPE_PLATFORM_SECRET_KEY!;
    let client = clients.get(`${key}:${account}`);
    // Every request carries Stripe-Account, so it acts on the business's own account
    if (!client) clients.set(`${key}:${account}`, (client = new Stripe(key, { stripeAccount: account })));
    return client;
  }
  const key = await tenantSecret("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set for this business");
  let client = clients.get(key);
  if (!client) clients.set(key, (client = new Stripe(key)));
  return client;
}

/**
 * Tuli's fee on a payment of this size, in øre: only through Stripe Connect, and only when the
 * business has a platformFee in its settings (0 until the price is decided). Never above the amount.
 */
export async function platformFeeOre(amountOre: number): Promise<number> {
  if (!(await connectedAccount())) return 0;
  const fee = (await getSite()).platformFee;
  if (!fee) return 0;
  return Math.min(amountOre, Math.max(0, Math.round((amountOre * fee.percent) / 100 + fee.fixedOre)));
}
