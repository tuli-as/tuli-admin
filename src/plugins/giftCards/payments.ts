import { sendGiftCardPaidEmails } from "@/lib/email/notify";
import { cancelPendingGiftCard, ensureBonusGiftCard, markGiftCardPaid } from "./lib/gift-cards";
import { afterForTenant } from "@/lib/tenant/context";
import { definePluginPayments, paymentIntentId } from "../define-payments";

// A gift card bought online (createGiftCardCheckoutSession in src/lib/stripe/checkout.ts)
export default definePluginPayments({
  id: "giftCards",
  checkout: {
    giftcard: {
      paid: async (session) => {
        const giftCardId = Number(session.metadata?.giftCardId);
        if (!giftCardId) return false;
        const newlyPaid = await markGiftCardPaid(giftCardId, {
          buyerEmail: session.customer_details?.email ?? undefined,
          buyerName: session.customer_details?.name ?? undefined,
          paymentIntentId: paymentIntentId(session.payment_intent),
        });
        // Before the e-mails, so the buyer gets the bonus code in the same e-mail. If it fails, the
        // gift card e-mail still goes out, and the error makes the webhook retry the bonus.
        const bonusOre = Number(session.metadata?.bonusOre ?? 0);
        let bonusError: unknown = null;
        if (bonusOre > 0) {
          try {
            await ensureBonusGiftCard(giftCardId, bonusOre);
          } catch (error) {
            console.error("[gift-card] could not create bonus card", { giftCardId, bonusOre, error: String(error) });
            bonusError = error;
          }
        }
        if (newlyPaid) await afterForTenant(() => sendGiftCardPaidEmails(giftCardId));
        if (bonusError) throw bonusError;
        return true;
      },
      failed: async (session) => {
        await cancelPendingGiftCard(Number(session.metadata?.giftCardId));
      },
    },
  },
});
