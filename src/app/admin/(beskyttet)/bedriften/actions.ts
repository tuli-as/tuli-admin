"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import type { FormState } from "@/lib/form-state";
import { saveBusiness, setOrgNumber, type BusinessInput } from "@/lib/tenant/self-serve";
import { logSiteEvent } from "@/lib/tenant/site-events";

/** Innstillinger → Bedriften min: the details, saved at once; the error, or null */
export async function saveBusinessAction(input: BusinessInput): Promise<string | null> {
  const admin = await requireAdmin("/admin/bedriften");
  try {
    const error = await saveBusiness(input);
    if (error) return error;
    await logSiteEvent(admin, "bedriften", "Endret Bedriften min");
  } catch (error) {
    return error instanceof Error ? error.message : "Kunne ikke lagre.";
  }
  revalidatePath("/admin", "layout");
  return null;
}

/** The organisation number, checked in Enhetsregisteret (setOrgNumber); the legal name follows it */
export async function saveOrgNumberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("/admin/bedriften");
  try {
    const error = await setOrgNumber(String(formData.get("orgNumber") ?? ""));
    if (error) return { error };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke lagre." };
  }
  revalidatePath("/admin", "layout");
  return { ok: "Lagret. Navnet og nummeret fra Enhetsregisteret står nå på nettsiden." };
}
