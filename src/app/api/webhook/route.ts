import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, isStripeConfigured } from "@/lib/stripe/config";
import { handleStripeEvent } from "@/lib/stripe/events";
import { tenantSecret } from "@/lib/tenant/context";

// Stripe webhook. In each business's Stripe dashboard, send these events to
// https://<its domain>/api/webhook: checkout.session.completed,
// checkout.session.async_payment_succeeded, checkout.session.async_payment_failed and
// checkout.session.expired. The domain decides the business (src/proxy.ts), and its own
// STRIPE_WEBHOOK_SECRET checks the signature, so one business's events can never be applied to another.

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  const secret = await tenantSecret("STRIPE_WEBHOOK_SECRET");
  if (!signature || !secret || !(await isStripeConfigured())) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = (await getStripe()).webhooks.constructEvent(await request.text(), signature, secret);
  } catch (error) {
    console.error("[stripe-webhook] signature verification failed", error);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    await handleStripeEvent(event);
  } catch (error) {
    // 500 makes Stripe retry later
    console.error("[stripe-webhook] could not handle event", { type: event.type, error });
    return NextResponse.json({ error: "Could not handle event" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
