import "server-only";
import { getTenant, getTenantId } from "./context";
import { getAdmin } from "@/lib/auth/admin";
import { workingCopy } from "./drafts";
import { isSitePreview } from "./preview";
import { loadTenantById } from "./registry";
import { constantsOf } from "./site-constants";
import { withTexts } from "./copy-rules";
import type { SiteDraft, TenantModules, TenantSettings } from "./types";
import { navLinks } from "./site-design";
import { listPublishedPages } from "@/plugins/pages/api/pages";

// What the standard template is drawn from. Visitors get the published settings. The owner's preview
// (src/lib/tenant/preview.ts) gets them with their own working copy from the builder laid over
// (drafts.ts; before that, settings.siteDraft), read straight from the register so a change shows at
// once on every instance. Only the standard
// template's own parts use this (layout, header, footer, home, about), and the pages of the functions
// whose texts the builder edits (siteSettings); everything else reads getSite().

/** The settings with a draft from the editor laid over them */
export function applyDraft(settings: TenantSettings, draft: SiteDraft | undefined): TenantSettings {
  if (!draft) return settings;
  return {
    ...settings,
    content: draft.content,
    design: draft.design,
    nav: draft.nav,
    social: draft.social,
    // The logo and the contact details are not in the draft any more: they are the business's own,
    // saved at once under Innstillinger → Bedriften min (Ryan 2026-11-29), so the live ones are shown
    brand: { ...(settings.brand ?? { logo: "" }), themeColor: draft.themeColor || undefined, tagline: draft.tagline || undefined },
    // The texts on the functions' own pages: the changes in the draft over the business's own
    copy: draft.texts ? withTexts(settings.copy, draft.texts) : settings.copy,
  };
}

/** What this admin is working on in the builder, if anything; nothing if it cannot be read */
async function ownDraft(tenantId: string): Promise<SiteDraft | undefined> {
  const admin = await getAdmin();
  if (!admin) return undefined;
  try {
    return (await workingCopy(tenantId, admin.id))?.data;
  } catch (error) {
    console.error("[nettside] could not read the working copy", { error: String(error) });
    return undefined;
  }
}

/**
 * Whether this admin has changes that are not published: a working copy that is changed, or opened from
 * a draft. Only then the website says it is a preview (Ryan 2026-11-27: the preview stays switched on in
 * the browser after the editor, and the bar showed on the live website too).
 */
export async function hasUnpublishedDraft(tenantId: string): Promise<boolean> {
  const admin = await getAdmin();
  if (!admin) return false;
  try {
    const copy = await workingCopy(tenantId, admin.id);
    return Boolean(copy && (copy.changed || copy.basedOn));
  } catch {
    return false;
  }
}

export async function siteForRender() {
  const preview = await isSitePreview();
  const fresh = preview ? await loadTenantById(await getTenantId()) : null;
  const draft = fresh ? ((await ownDraft(fresh.id)) ?? fresh.settings.siteDraft) : undefined;
  const tenant = fresh ? { ...fresh, settings: applyDraft(fresh.settings, draft) } : await getTenant();
  return { settings: tenant.settings, modules: tenant.modules, c: constantsOf(tenant), preview, published: tenant.sitePublished };
}

/**
 * The settings for a function's own page with texts from the builder (Gavekort, Kundeklubb, Behandlinger;
 * PLUGIN_TEXTS): the published ones, or in the owner's preview with their working copy laid over, so the
 * texts they are writing show before they are published (Ryan 2026-12-16)
 */
export async function siteSettings(): Promise<TenantSettings> {
  return (await siteForRender()).settings;
}

/** The owner's menu, without links to own pages that are not there (deleted, or Egne sider off) */
export async function navFor(settings: TenantSettings, modules: TenantModules): Promise<TenantSettings["nav"]> {
  if (!settings.nav) return undefined;
  const oldPages = modules.pages ? (await listPublishedPages()).map((p) => p.slug) : [];
  return { ...settings.nav, items: navLinks(settings.nav.items, settings.content, modules, oldPages) };
}
