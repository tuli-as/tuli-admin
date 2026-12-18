"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { getAuth } from "@/lib/auth/server";
import { deleteOwnBusiness, leaveBusiness } from "@/lib/tenant/delete-business";
import type { FormState } from "@/lib/form-state";

export async function saveNameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim().slice(0, 100);
  if (name.length < 2) return { error: "Skriv navnet ditt." };
  try {
    await (await getAuth()).updateUser({ name });
  } catch {
    return { error: "Kunne ikke lagre navnet." };
  }
  revalidatePath("/admin", "layout");
  return { ok: "Lagret." };
}

export async function leaveAction(): Promise<FormState> {
  const admin = await requireAdmin();
  const error = await leaveBusiness(admin);
  if (error) return { error };
  await (await getAuth()).signOut().catch(() => undefined);
  redirect("/");
}

export async function deleteBusinessAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Only an owner may delete the business (the subscription's area, roles.ts)
  const admin = await requireAdmin("/admin/abonnement");
  if (formData.get("understood") !== "on") return { error: "Kryss av for at du forstår at alt slettes for godt." };
  let error: string | null;
  try {
    error = await deleteOwnBusiness(admin, String(formData.get("confirm") ?? ""));
  } catch (e) {
    console.error("[delete-business] failed", { error: e instanceof Error ? e.message : String(e) });
    return { error: "Noe gikk galt under slettingen. Ta kontakt med Tuli, så rydder vi resten." };
  }
  if (error) return { error };
  // The business, its login and its address are gone: nothing to come back to here
  redirect("https://tuli.no");
}
