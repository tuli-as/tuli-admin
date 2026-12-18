import type Stripe from "stripe";
import type { PluginId } from "./registry";

// Betalingene en plugin eier (docs/plugins.md, fase 3), i src/plugins/<id>/payments.ts: kjernen tar imot hendelsen
// fra Stripe eller Vipps (src/lib/stripe/events.ts, checkout.ts og src/lib/payments/vipps-orders.ts) og sender den
// til pluginen som eier den, ut fra `metadata.kind` hos Stripe og referansen hos Vipps. Bare på serveren.
// En betaling sendes videre også når pluginen er slått av: kunden har betalt, og det må kobles til.
// Kassen er ikke her: den er lovregulert og flyttes sist, uendret (`cash` og `-k12-` står i kjernen).

/** A Stripe Checkout session this plugin made */
export interface CheckoutHandler {
  /** Paid: connects it to what was bought. False when there is nothing to connect it to. */
  paid: (session: Stripe.Checkout.Session) => Promise<boolean>;
  /** Failed or expired: frees what was held. Without it, the default (the shop's orders) is tried. */
  failed?: (session: Stripe.Checkout.Session) => Promise<void>;
}

/** A Vipps payment this plugin made, known by its reference */
export interface VippsHandler {
  reference: RegExp;
  sync: (reference: string) => Promise<unknown>;
}

export interface PluginPayments {
  id: PluginId;
  /** Stripe Checkout, by `metadata.kind` */
  checkout?: Record<string, CheckoutHandler>;
  /** Checkout without a kind of its own (an order in the shop, `metadata.orderId`). Only one plugin has it. */
  checkoutDefault?: CheckoutHandler;
  /** Vipps payments that are not orders in the shop */
  vipps?: VippsHandler[];
}

export const definePluginPayments = (payments: PluginPayments) => payments;

/** The payment intent's id, whether Stripe sent the object or the id */
export const paymentIntentId = (pi: string | { id: string } | null) => (typeof pi === "string" ? pi : pi?.id);
