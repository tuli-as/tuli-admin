import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getPlatformStripe } from "@/lib/stripe/config";
import { handleStripeEvent } from "@/lib/stripe/events";
import { findTenantByStripeAccount, updateTenantSettings } from "@/lib/tenant/registry";
import { runWithTenant } from "@/lib/tenant/context";

// Stripe Connect webhook (fase 1, steg 8): one endpoint on Tuli's Stripe platform for events from
// every connected account ("Events from connected accounts" in the Stripe dashboard), sent to
// /api/stripe/connect-webhook on the platform's own address. The event's account decides the
// business, and STRIPE_PLATFORM_WEBHOOK_SECRET (platform env) checks the signature. src/proxy.ts
// lets this path through without a business from the hostname.

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const stripe = getPlatformStripe();
  const secret = process.env.STRIPE_PLATFORM_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !secret || !signature) return NextResponse.json({ error: "Webhook is not configured" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch (error) {
    console.error("[stripe-connect-webhook] signature verification failed", error);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const tenant = event.account ? await findTenantByStripeAccount(event.account) : null;
  // Not one of ours (or not connected any more): acknowledge, so Stripe does not keep retrying
  if (!tenant) return NextResponse.json({ received: true, ignored: true });

  // The business disconnected Tuli in its own Stripe: back to its own key (Ryan 2026-11-27)
  if (event.type === "account.application.deauthorized") {
    await updateTenantSettings(tenant.id, { stripeConnect: null as unknown as undefined });
    console.info("[stripe-connect-webhook] deauthorized", { tenant: tenant.id, account: event.account });
    return NextResponse.json({ received: true });
  }

  try {
    await runWithTenant(tenant.id, () => handleStripeEvent(event));
  } catch (error) {
    console.error("[stripe-connect-webhook] could not handle event", { tenant: tenant.id, type: event.type, error });
    return NextResponse.json({ error: "Could not handle event" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
