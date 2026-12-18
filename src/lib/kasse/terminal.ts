import "server-only";
import type Stripe from "stripe";

// Den åpne utgaven har ingen kasse: ingen kortbetaling hører til en.

export async function settleCard(_intent: Stripe.PaymentIntent): Promise<boolean> {
  return false;
}
