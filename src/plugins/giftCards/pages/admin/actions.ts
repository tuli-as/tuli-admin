"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { parseKronerToOre } from "@/lib/admin/money";
import { createGiftCard, getGiftCard, isUsable, redeemGiftCard } from "../../lib/gift-cards";
import { siteConstants } from "@/lib/tenant/site-constants";
import { revalidateSitePath } from "@/lib/tenant/cache";

export interface GiftFormState {
  error?: string;
  message?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

/** Gift card sold in the clinic (paid there), or given away */
export async function createClinicGiftCard(_prev: GiftFormState, formData: FormData): Promise<GiftFormState> {
  const { GIFT_CARD_MAX } = await siteConstants();
  const admin = await requireAdmin("/admin/gavekort");
  const amountOre = parseKronerToOre(text(formData, "amount", 12));
  // NaN (not a number) fails the "> 0" test too
  if (amountOre == null || !(amountOre > 0) || amountOre > GIFT_CARD_MAX * 100) {
    return { error: `Skriv inn et beløp mellom 1 og ${GIFT_CARD_MAX.toLocaleString("nb-NO")} kr.` };
  }
  const card = await createGiftCard({
    amountOre,
    recipientName: text(formData, "recipient", 60),
    message: text(formData, "message", 200),
    note: [text(formData, "note", 500), `Laget av ${admin.email}`].filter(Boolean).join(" · "),
    source: "klinikk",
    paid: true,
  });
  await revalidateSitePath("/admin/gavekort");
  redirect(`/admin/gavekort/${card.id}?ny=1`);
}

/** Gift card used in the clinic: take the amount off the balance */
export async function registerClinicUse(_prev: GiftFormState, formData: FormData): Promise<GiftFormState> {
  const admin = await requireAdmin("/admin/gavekort");
  const id = Number(formData.get("id"));
  const card = Number.isInteger(id) ? await getGiftCard(id) : null;
  if (!card) return { error: "Fant ikke gavekortet." };
  if (!isUsable(card)) return { error: "Gavekortet kan ikke brukes (brukt opp, utløpt eller kansellert)." };

  const amountOre = parseKronerToOre(text(formData, "amount", 12));
  if (amountOre == null || !(amountOre > 0)) return { error: "Skriv inn beløpet som skal trekkes." };
  if (amountOre > card.balanceOre) return { error: "Beløpet er større enn saldoen på gavekortet." };

  await redeemGiftCard(id, amountOre, { place: "klinikk", note: text(formData, "note", 200), createdBy: admin.email });
  await revalidateSitePath(`/admin/gavekort/${id}`);
  await revalidateSitePath("/admin/gavekort");
  return { message: "Registrert." };
}

export async function cancelGiftCard(formData: FormData): Promise<void> {
  await requireAdmin("/admin/gavekort");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await getDb().update(schema.giftCards).set({ status: "cancelled" }).where(eq(schema.giftCards.id, id));
  await revalidateSitePath(`/admin/gavekort/${id}`);
  await revalidateSitePath("/admin/gavekort");
}
