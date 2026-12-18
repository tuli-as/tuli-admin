"use server";

import { customerGate } from "@/lib/live/gate";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { getCustomer } from "@/lib/auth/customer";
import { createGiftCard, getGiftCardByCode, unusableReason } from "../../lib/gift-cards";
import { isStripeConfigured } from "@/lib/stripe/config";
import { createGiftCardCheckoutSession } from "@/lib/stripe/checkout";
import { activeGiftCardBonus } from "@/plugins/campaigns/api/campaigns";
import { giftCardBonusOre } from "../../lib/bonus";
import { siteConstants } from "@/lib/tenant/site-constants";
import { hasModule } from "@/lib/tenant/context";

export interface BuyState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function buyGiftCard(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const closed = await customerGate();
  if (closed) return { error: closed };
  // A server action is an open address: gift cards that are off cannot be bought by calling it directly
  if (!(await hasModule("giftCards"))) return { error: "Kjøp av gavekort på nett er ikke åpnet ennå." };
  const { GIFT_CARD_MAX, GIFT_CARD_MIN } = await siteConstants();
  if (!hasDatabase() || !(await isStripeConfigured())) return { error: "Kjøp av gavekort på nett er ikke åpnet ennå." };

  const amount = Number(text(formData, "amount", 10).replace(/\s/g, ""));
  if (!Number.isInteger(amount) || amount < GIFT_CARD_MIN || amount > GIFT_CARD_MAX) {
    return { error: `Velg et beløp mellom ${GIFT_CARD_MIN} og ${GIFT_CARD_MAX.toLocaleString("nb-NO")} kr.` };
  }
  const buyerEmail = text(formData, "email", 200).toLowerCase();
  if (!EMAIL_PATTERN.test(buyerEmail)) return { error: "Skriv inn e-posten din, så du får kvitteringen." };

  const customer = await getCustomer();
  const card = await createGiftCard({
    amountOre: amount * 100,
    buyerEmail,
    buyerName: customer?.name ?? "",
    recipientName: text(formData, "recipient", 60),
    message: text(formData, "message", 200),
    source: "nett",
  });

  const h = await headers();
  const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  let url: string | null = null;
  try {
    // The campaign that runs when the customer buys decides the bonus (created once paid)
    const rule = await activeGiftCardBonus();
    const bonus = rule ? { ore: giftCardBonusOre(card.amountOre, rule), campaignId: rule.campaignId } : null;
    const session = await createGiftCardCheckoutSession(card, baseUrl, bonus?.ore ? bonus : null);
    await getDb().update(schema.giftCards).set({ stripeSessionId: session.id }).where(eq(schema.giftCards.id, card.id));
    url = session.url;
  } catch (error) {
    console.error("[gift-card] could not create Stripe session", { giftCardId: card.id, error: String(error) });
  }
  if (!url) {
    await getDb().delete(schema.giftCards).where(eq(schema.giftCards.id, card.id));
    return { error: "Vi fikk ikke kontakt med betalingen. Prøv igjen om litt." };
  }
  redirect(url);
}

export type BalanceState = { error?: string; code?: string; balanceOre?: number; amountOre?: number; expiresAt?: string };

export async function checkBalance(_prev: BalanceState, formData: FormData): Promise<BalanceState> {
  if (!hasDatabase()) return { error: "Saldo kan ikke sjekkes akkurat nå." };
  const card = await getGiftCardByCode(text(formData, "code", 40));
  if (!card || card.status === "pending") return { error: "Fant ikke gavekortet. Sjekk koden og prøv igjen." };
  const reason = unusableReason(card);
  if (reason && card.balanceOre > 0) return { error: reason };
  return {
    code: card.code,
    balanceOre: card.balanceOre,
    amountOre: card.amountOre,
    expiresAt: card.expiresAt?.toISOString(),
  };
}
