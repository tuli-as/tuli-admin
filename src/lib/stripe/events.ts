import "server-only";
import type Stripe from "stripe";
import { syncPaidSession } from "./checkout";
import { checkoutFailed } from "@/plugins/payments";

/**
 * What a Stripe event means for the current business: a paid, failed or expired checkout. Used by
 * the business's own webhook (/api/webhook) and by the Stripe Connect webhook for connected accounts
 * (/api/stripe/connect-webhook), which runs it inside that business. A checkout goes to the plugin that
 * made it (`metadata.kind`, src/plugins/<id>/payments.ts); the cash register's card payments stay here.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await syncPaidSession(event.data.object.id);
      break;
    // A card payment in the cash register (src/lib/kasse/terminal.ts); the register also checks it itself
    case "payment_intent.succeeded":
      if (event.data.object.metadata?.kind === "cash") {
        const { settleCard } = await import("@/lib/kasse/terminal");
        await settleCard(event.data.object);
      }
      break;
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const failed = checkoutFailed(event.data.object.metadata?.kind);
      if (failed) await failed(event.data.object);
      break;
    }
  }
}
