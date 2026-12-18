"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { requestModule, setModule, setModules, setSiteVisible } from "@/lib/tenant/self-serve";
import { MODULE_LABELS, type TenantModules } from "@/lib/tenant/types";
import { logSiteEvent } from "@/lib/tenant/site-events";
import { SELF_SERVE_MODULES } from "@/lib/tenant/industry";

export interface FormState {
  error?: string;
  ok?: string;
}

export async function saveModulesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("/admin/funksjoner/alle");
  const wanted = Object.fromEntries(SELF_SERVE_MODULES.map((m) => [m, formData.get(m) === "on"]));
  try {
    await setModules(wanted);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke lagre." };
  }
  revalidatePath("/admin", "layout");
  return { ok: "Lagret. Menyen og nettsiden er oppdatert." };
}

/** One switch on Funksjoner: saved at once, and the menu and the website follow */
export async function toggleModuleAction(module: string, on: boolean): Promise<{ modules?: TenantModules; error?: string }> {
  const admin = await requireAdmin("/admin/funksjoner/alle");
  try {
    const modules = await setModule(module, on);
    const label = MODULE_LABELS[module as keyof TenantModules] ?? module;
    await logSiteEvent(admin, "funksjon", `${on ? "Slo på" : "Slo av"} ${label}`);
    revalidatePath("/admin", "layout");
    return { modules };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke lagre." };
  }
}

/** «Vis for kundene»: a function that is on, shown to the visitors or hidden while it is built */
export async function setSiteVisibleAction(module: string, visible: boolean): Promise<{ hidden?: string[]; error?: string }> {
  const admin = await requireAdmin("/admin/funksjoner/alle");
  try {
    const hidden = await setSiteVisible(module, visible);
    const label = MODULE_LABELS[module as keyof TenantModules] ?? module;
    await logSiteEvent(admin, "funksjon", visible ? `Viser ${label} for kundene` : `Skjulte ${label} for kundene`);
    revalidatePath("/admin", "layout");
    return { hidden };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke lagre." };
  }
}

export async function requestModuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/funksjoner/alle");
  try {
    const error = await requestModule(String(formData.get("module") ?? ""), admin.email, String(formData.get("note") ?? ""));
    if (error) return { error };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke sende." };
  }
  revalidatePath("/admin/funksjoner", "layout");
  return { ok: "Sendt. Tuli tar kontakt for å sette det opp." };
}
