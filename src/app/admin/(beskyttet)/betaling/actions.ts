"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isTuliAdmin, requireAdmin } from "@/lib/auth/admin";
import { makeState, startUrl, stripeConnectClientId } from "@/lib/stripe/oauth";
import { getPlatformStripe } from "@/lib/stripe/config";
import { getSite, getTenantId } from "@/lib/tenant/context";
import { updateTenantSettings } from "@/lib/tenant/registry";
import { goLiveUrl } from "@/lib/live/gate";

/**
 * Starts (or continues) Stripe onboarding through Tuli's platform (Stripe Connect, fase 1, steg 8):
 * creates the business's Stripe account the first time, then sends the admin to Stripe's own
 * onboarding (company, owner, ID, bank account). The account is only used for payments once
 * onboarding is done (page.tsx turns stripeConnect.active on when Stripe says it can take payments).
 */
export async function startStripeOnboarding(): Promise<void> {
  await requireAdmin("/admin/betaling");
  // Taking payment is going live (src/lib/live)
  const needsLive = await goLiveUrl("betaling");
  if (needsLive) redirect(needsLive);
  const stripe = getPlatformStripe();
  if (!stripe) throw new Error("Stripe Connect er ikke satt opp hos Tuli ennå.");
  const [id, site] = await Promise.all([getTenantId(), getSite()]);
  // Betaling is setting up payment through Tuli, for every business (Ryan 2026-11-27)

  let accountId = site.stripeConnect?.accountId;
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "express",
      country: "NO",
      email: site.email || undefined,
      business_type: "company",
      company: { name: site.companyName },
      business_profile: { url: site.siteUrl, name: site.companyName },
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { tenant: id },
    });
    accountId = account.id;
    await updateTenantSettings(id, { stripeConnect: { accountId, active: false } });
  }

  const h = await headers();
  const base = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${base}/admin/betaling?stripe=pa-nytt`,
    return_url: `${base}/admin/betaling?stripe=ferdig`,
  });
  redirect(link.url);
}

/**
 * «Koble Stripe-kontoen deres til Tuli» (Ryan 2026-11-27): a business with its own Stripe account (set up
 * by Tuli) logs in to it at Stripe and allows Tuli (OAuth, src/lib/stripe/oauth.ts). Tuli's own
 * Any admin of the business starts it (Ryan 2026-11-27: Betaling is setting up payment through Tuli).
 */
export async function startStripeOAuth(): Promise<void> {
  const admin = await requireAdmin("/admin/betaling");
  const needsLive = await goLiveUrl("betaling");
  if (needsLive) redirect(needsLive);
  const site = await getSite();
  if (!getPlatformStripe() || !stripeConnectClientId()) throw new Error("Stripe Connect er ikke satt opp hos Tuli ennå.");
  redirect(startUrl(makeState(await getTenantId(), admin.email), site.email || undefined));
}

/** Back to the business's own Stripe key: Tuli lets go of the account (it stays the business's) */
export async function disconnectStripeOAuth(): Promise<void> {
  const admin = await requireAdmin("/admin/betaling");
  if (!isTuliAdmin(admin)) throw new Error("Bare Tuli kan koble fra.");
  const [id, site] = await Promise.all([getTenantId(), getSite()]);
  const connect = site.stripeConnect;
  const stripe = getPlatformStripe();
  const clientId = stripeConnectClientId();
  if (connect?.via === "oauth" && stripe && clientId) {
    await stripe.oauth.deauthorize({ client_id: clientId, stripe_user_id: connect.accountId }).catch((error) => {
      console.error("[stripe-oauth] could not deauthorize", { tenant: id, error: String(error) });
    });
  }
  // null, not undefined: the settings are merged as JSON, where undefined is left out
  await updateTenantSettings(id, { stripeConnect: null as unknown as undefined });
  redirect("/admin/betaling?stripe=frakoblet");
}
