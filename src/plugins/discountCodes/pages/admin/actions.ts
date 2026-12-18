"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { normalizeCode, redemptions } from "../../api/discounts";
import { revalidateSitePath } from "@/lib/tenant/cache";

export interface DiscountFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
const wholeNumber = (value: string) => (value === "" ? null : Number.isInteger(Number(value)) && Number(value) >= 0 ? Number(value) : NaN);

/** "2026-10-31" as the start or end of that day in Norway */
function day(value: string, end: boolean): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return new Date(`${value}T${end ? "23:59:59" : "00:00:00"}+02:00`);
}

export async function saveDiscount(_prev: DiscountFormState, formData: FormData): Promise<DiscountFormState> {
  await requireAdmin("/admin/rabattkoder");
  const db = getDb();
  const existing = text(formData, "existing", 40);
  const code = existing || normalizeCode(text(formData, "code", 40));
  if (!/^[A-Z0-9-]{3,40}$/.test(code)) return { error: "Koden må ha 3–40 tegn: bokstaver A–Z, tall og bindestrek." };

  const type = formData.get("type") === "amount" ? "amount" : "percent";
  const value = Number(text(formData, "value", 10).replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return { error: "Skriv inn hvor mye rabatt koden gir." };
  if (type === "percent" && (value > 100 || !Number.isInteger(value))) return { error: "Prosent må være et helt tall fra 1 til 100." };

  const minKr = wholeNumber(text(formData, "minSubtotal", 7));
  const maxRedemptions = wholeNumber(text(formData, "maxRedemptions", 7));
  if (Number.isNaN(minKr) || Number.isNaN(maxRedemptions)) return { error: "Minstebeløp og antall må være hele tall." };

  const values = {
    description: text(formData, "description", 200),
    percentOff: type === "percent" ? value : null,
    amountOffOre: type === "amount" ? Math.round(value * 100) : null,
    firstOrderOnly: formData.get("firstOrderOnly") === "on",
    membersOnly: formData.get("membersOnly") === "on",
    minSubtotalOre: (minKr ?? 0) * 100,
    maxRedemptions,
    startsAt: day(text(formData, "startsAt", 10), false),
    endsAt: day(text(formData, "endsAt", 10), true),
    active: formData.get("active") === "on",
    updatedAt: new Date(),
  };

  if (existing) {
    await db.update(schema.discountCodes).set(values).where(eq(schema.discountCodes.code, existing));
  } else {
    const [clash] = await db.select({ code: schema.discountCodes.code }).from(schema.discountCodes).where(eq(schema.discountCodes.code, code));
    if (clash) return { error: `Koden ${code} finnes allerede.` };
    await db.insert(schema.discountCodes).values({ ...values, code });
  }
  await revalidateSitePath("/admin/rabattkoder");
  redirect("/admin/rabattkoder?lagret=1");
}

/** Deletes a code nobody has used; a used code is kept for the order history and switched off */
export async function deleteDiscount(formData: FormData): Promise<void> {
  await requireAdmin("/admin/rabattkoder");
  const code = text(formData, "code", 40);
  const db = getDb();
  if ((await redemptions(code)) > 0) {
    await db.update(schema.discountCodes).set({ active: false, updatedAt: new Date() }).where(eq(schema.discountCodes.code, code));
  } else {
    await db.delete(schema.discountCodes).where(eq(schema.discountCodes.code, code));
  }
  await revalidateSitePath("/admin/rabattkoder");
  redirect("/admin/rabattkoder");
}
