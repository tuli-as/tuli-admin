"use server";

import { goLiveUrl } from "@/lib/live/gate";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { getTenantId } from "@/lib/tenant/context";
import { listDrafts } from "@/lib/tenant/drafts";
import { logSiteEvent } from "@/lib/tenant/site-events";
import { deleteSiteDraft, discardSiteDraft, openDraft, renameSiteDraft, saveNamedDraft, saveShopLook, saveSite, saveSiteDraft, setAboutPage, setPublished } from "@/lib/tenant/self-serve";
import { fromBuilder, type BuilderSite as BuilderSiteShape } from "@/lib/tenant/builder-input";
// An alias: a type re-export (export type { … }) is compiled as a value in a "use server" file
export type BuilderSite = BuilderSiteShape;

export interface FormState {
  error?: string;
  ok?: string;
}

/** The builder, while someone works: their working copy, which their preview shows (not a draft) */
export async function saveBuilderDraft(site: BuilderSite, basedOn: string | null): Promise<{ error?: string }> {
  const admin = await requireAdmin("/admin/nettside");
  try {
    const error = await saveSiteDraft(fromBuilder(site), admin, basedOn);
    return error ? { error } : {};
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Forhåndsvisningen ble ikke oppdatert." };
  }
}

/** «Lagre»: over the draft that is open, or as a new draft with a name (Ryan 2026-11-24) */
export async function saveNamedDraftAction(site: BuilderSite, target: { id: string } | { name: string }): Promise<{ id?: string; error?: string }> {
  const admin = await requireAdmin("/admin/nettside");
  try {
    const result = await saveNamedDraft(fromBuilder(site), admin, target);
    if ("error" in result) return { error: result.error };
    const name = "name" in target ? target.name : (await draftName(target.id));
    await logSiteEvent(admin, "name" in target ? "utkast-laget" : "utkast-lagret", "name" in target ? `Lagde utkastet «${name}»` : `Lagret utkastet «${name}»`);
    revalidatePath("/admin/nettside", "layout");
    return { id: result.id };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke lagre utkastet." };
  }
}

/** Opens a draft in the builder (null = the published website) */
export async function openDraftAction(id: string | null): Promise<{ error?: string }> {
  const admin = await requireAdmin("/admin/nettside");
  const error = await openDraft(admin, id);
  return error ? { error } : {};
}

export async function renameDraftAction(id: string, name: string): Promise<{ error?: string }> {
  await requireAdmin("/admin/nettside");
  const error = await renameSiteDraft(id, name);
  revalidatePath("/admin/nettside", "layout");
  return error ? { error } : {};
}

export async function deleteDraftAction(id: string): Promise<void> {
  const admin = await requireAdmin("/admin/nettside");
  const name = await draftName(id);
  await deleteSiteDraft(id);
  await logSiteEvent(admin, "utkast-slettet", `Slettet utkastet «${name}»`);
  revalidatePath("/admin/nettside", "layout");
}

/** The builder's «Publiser»: the website becomes what is in it, and is put out if it was not */
export async function publishBuilder(site: BuilderSite, goLive: boolean): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin("/admin/nettside");
  let needsLive: string | null = null;
  try {
    const error = await saveSite(fromBuilder(site), admin);
    if (error) return { error };
    if (goLive) needsLive = await goLiveUrl("publiser");
    if (goLive && !needsLive) await setPublished(true);
    await logSiteEvent(admin, "publisert", goLive && !needsLive ? "Publiserte nettsiden for første gang" : "Publiserte endringene");
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke publisere." };
  }
  revalidatePath("/admin", "layout");
  if (needsLive) redirect(needsLive);
  return { ok: goLive ? "Nettsiden er publisert, og alle kan se den." : "Publisert. Endringene vises på nettsiden." };
}

/** «Forkast endringene»: back to the draft it was opened from, or the published website */
export async function discardDraftAction(): Promise<void> {
  const admin = await requireAdmin("/admin/nettside");
  await discardSiteDraft(admin);
  revalidatePath("/admin/nettside", "layout");
}

/** Nettside → Om oss: the page on or off; the error, or null */
export async function setAboutAction(on: boolean): Promise<string | null> {
  const admin = await requireAdmin("/admin/nettside");
  try {
    await setAboutPage(on);
    await logSiteEvent(admin, "side", on ? "Slo på Om oss" : "Slo av Om oss");
  } catch (error) {
    return error instanceof Error ? error.message : "Kunne ikke endre.";
  }
  revalidatePath("/admin", "layout");
  return null;
}

export async function publishAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/nettside");
  const published = formData.get("publish") === "on";
  const needsLive = published ? await goLiveUrl("publiser") : null;
  if (needsLive) redirect(needsLive);
  try {
    await setPublished(published);
    await logSiteEvent(admin, published ? "publisert" : "tatt-ned", published ? "Publiserte nettsiden" : "Tok ned nettsiden");
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kunne ikke endre." };
  }
  revalidatePath("/admin", "layout");
  return { ok: published ? "Nettsiden er publisert." : "Nettsiden viser «Kommer snart» igjen." };
}

/** Nettside → Butikken: how the web shop shows its products (Ryan 2026-11-26) */
export async function saveShopLookAction(look: unknown): Promise<string | null> {
  const admin = await requireAdmin("/admin/nettside");
  try {
    const error = await saveShopLook(look);
    if (!error) await logSiteEvent(admin, "butikk", "Endret utseendet på nettbutikken");
    return error;
  } catch (error) {
    return error instanceof Error ? error.message : "Kunne ikke lagre.";
  }
}

/** A draft's name, for the change log */
async function draftName(id: string): Promise<string> {
  const drafts = await listDrafts(await getTenantId()).catch(() => []);
  return drafts.find((d) => d.id === id)?.name || "Utkast";
}
