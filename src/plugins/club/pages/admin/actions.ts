"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { adjustBonus, saveBonusSettings } from "../../api/bonus";
import type { BonusSettings } from "../../shared/bonus-rules";
import { findUserIdByEmail } from "../../api/club";
import { revalidateSitePath } from "@/lib/tenant/cache";

export interface BonusFormState {
  error?: string;
  saved?: boolean;
}

const num = (formData: FormData, key: string) => Number(String(formData.get(key) ?? "").replace(",", ".").trim());
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

async function refresh() {
  await revalidateSitePath("/admin/bonus");
  await revalidateSitePath("/kundeklubb");
  await revalidateSitePath("/konto");
}

export async function saveBonusRules(_prev: BonusFormState, formData: FormData): Promise<BonusFormState> {
  await requireAdmin("/admin/bonus");
  const perThousandKr = num(formData, "perThousandKr");
  const minUseKr = num(formData, "minUseKr");
  const maxSharePercent = num(formData, "maxSharePercent");
  const expiryMonths = num(formData, "expiryMonths");
  if (!(perThousandKr > 0 && perThousandKr <= 500)) return { error: "Bonus per 1000 kr må være mellom 1 og 500 kr." };
  if (!(minUseKr >= 0 && minUseKr <= 10000)) return { error: "Minstebeløpet må være mellom 0 og 10 000 kr." };
  if (!(maxSharePercent >= 1 && maxSharePercent <= 100)) return { error: "Andelen må være mellom 1 og 100 %." };
  if (!(Number.isInteger(expiryMonths) && expiryMonths >= 0 && expiryMonths <= 60)) return { error: "Utløp må være 0–60 måneder (0 = aldri)." };

  let campaign: BonusSettings["campaign"] = null;
  if (formData.get("campaign") === "on") {
    const multiplier = num(formData, "multiplier");
    const from = String(formData.get("from") ?? "");
    const to = String(formData.get("to") ?? "");
    if (!(multiplier > 1 && multiplier <= 10)) return { error: "Kampanjen må gi mer enn vanlig, for eksempel 2 for dobbel bonus." };
    if (!isDate(from) || !isDate(to) || to < from) return { error: "Velg første og siste dag for kampanjen." };
    campaign = { multiplier, from, to };
  }

  await saveBonusSettings({
    enabled: formData.get("enabled") === "on",
    perThousandKr: Math.round(perThousandKr * 10) / 10,
    minUseKr: Math.round(minUseKr),
    maxSharePercent: Math.round(maxSharePercent),
    expiryMonths,
    campaign,
  });
  await refresh();
  return { saved: true };
}

export async function adjustBonusAction(_prev: BonusFormState, formData: FormData): Promise<BonusFormState> {
  const admin = await requireAdmin("/admin/bonus");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const kr = num(formData, "amount");
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!email) return { error: "Skriv inn kundens e-post." };
  if (!Number.isFinite(kr) || kr === 0 || Math.abs(kr) > 100000) return { error: "Skriv inn et beløp, for eksempel 100 eller -50." };
  if (!note) return { error: "Skriv en kort begrunnelse. Kunden ser den på Min konto." };
  const userId = await findUserIdByEmail(email);
  if (!userId) return { error: "Fant ingen kundekonto med den e-posten." };
  await adjustBonus(userId, Math.round(kr * 100), note, admin.email);
  await refresh();
  return { saved: true };
}
