import "server-only";
import { pushToDriftLater } from "@/lib/push/drift";
import { moduleText } from "@/lib/push/text";
import { cleanButtonLook } from "./looks";
import { cleanColumns, cleanElements, cleanLooks, cleanRich, isExternal, safeHref, videoSource } from "./rich-text";
import { revalidatePath, updateTag } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { moduleRequests } from "@/db/platform-schema";
import { getTenant, tenantRowTag } from "./context";
import { hasSelfServeAdmin, siteEditor } from "./admin-mode";
import { companyFromRegister } from "./company";
import { isOnRequest, isSelfServe, MODULE_RULES, SELF_SERVE_MODULES } from "./industry";
import { definiteName } from "@/plugins/registry";
import { loadTenantById, platformDb, updateTenant, updateTenantCopy, updateTenantSettings, type Tenant } from "./registry";
import { cleanCopy, textChanges } from "./copy-rules";
import { migratePlugins, pluginsToMigrate } from "./migrate";
import { moduleOn } from "./modules";
import { getSecret } from "./secrets";
import { changeAllDrafts, createDraft, draftData, dropWorkingCopy, listDrafts, MAX_DRAFTS, putWorkingCopy, renameDraft, workingCopy, deleteDraft, updateDraft, type DraftInfo, type WorkingCopy } from "./drafts";
import type { AdminUser } from "@/lib/auth/admin";
import type { PhotoCredit, ShopLook, SiteBlock, SiteContent, SiteDesign, SiteDraft, SiteLink, SitePage, TenantModules, TenantSettings } from "./types";
import { BLOCKS, blockOfModule, freePageSlug, isSurface, linkOptions, RESERVED_PAGE_SLUGS, slugify, SOCIAL, withFunctionBlock, type BlockKind } from "./site-design";
import { listPublishedPages } from "@/plugins/pages/api/pages";
import { platformFrom } from "@/lib/email/platform-sender";
import { isLive } from "@/lib/live/rules";
import { resendPost } from "@/lib/email/resend";
import { cleanTones } from "./luftig";

// What a business that signed up itself changes on its own in the admin (docs/programvare.md):
// its modules (Innstillinger → Funksjoner), its website (Innstillinger → Nettside) and whether the
// site is published. Kasse and journal are asked for, and Tuli sets them up. Businesses set up by
// Tuli are refused here: Tuli changes them.

/** The business of the request, when it signed up itself */
async function selfServeTenant() {
  const tenant = await getTenant();
  if (tenant.createdVia !== "registrering") throw new Error("Denne bedriften er satt opp av Tuli. Ta kontakt for å endre dette.");
  return tenant;
}

/**
 * The business of the request, when it edits its website in the admin's builder: signed up itself,
 * or set up by Tuli with the self-serve admin (siteEditor, admin-mode.ts). Taking the site down and the
 * organisation number stay with selfServeTenant.
 */
async function siteTenant() {
  const tenant = await getTenant();
  if (!siteEditor(tenant)) throw new Error("Nettsiden til denne bedriften er laget av Tuli. Ta kontakt for å endre den.");
  return tenant;
}

/**
 * The business of the request, when it has the self-serve admin (signed up itself, or settings.
 * selfServeAdmin, admin-mode.ts): it switches its functions on and off and asks for kasse and
 * journal itself. Its website, keys and deletion are not opened by this (selfServeTenant).
 */
async function adminTenant() {
  const tenant = await getTenant();
  if (!hasSelfServeAdmin(tenant)) throw new Error("Denne bedriften er satt opp av Tuli. Ta kontakt for å endre dette.");
  return tenant;
}

/**
 * Shows the change at once: the business's row in the shared data cache first, then its public
 * pages, so they are rebuilt with the new settings on every instance
 */
const refreshSite = (id: string) => {
  updateTag(tenantRowTag(id));
  revalidatePath(`/sites/${id}`, "layout");
};

/**
 * Makes the tables of the plugins switched on now (their own migrations, docs/plugins.md fase 5) before they are
 * saved as on, so a plugin never runs without its tables. Nothing happens for plugins without own migrations.
 */
async function prepareSwitchedOn(tenant: Tenant, next: TenantModules) {
  const now = pluginsToMigrate(next).filter((m) => !moduleOn(tenant.modules, m));
  if (!now.length) return;
  const url = await getSecret(tenant.id, "DATABASE_URL");
  if (!url) throw new Error("Fant ikke databasen til bedriften. Ta kontakt med Tuli.");
  await migratePlugins(url, next, { only: now });
}

export async function setModules(wanted: Record<string, boolean>): Promise<TenantModules> {
  const tenant = await adminTenant();
  const next: TenantModules = { ...tenant.modules };
  for (const m of SELF_SERVE_MODULES) {
    if (wanted[m]) next[m] = true;
    else delete next[m];
  }
  // Behandlinger is what booking books, so booking keeps it on
  if (next.booking) next.treatments = true;
  await prepareSwitchedOn(tenant, next);
  await updateTenant(tenant.id, { modules: next });
  refreshSite(tenant.id);
  return next;
}

/** Switches one function on or off (Funksjoner), with what follows it. Returns the functions after. */
export async function setModule(module: string, on: boolean): Promise<TenantModules> {
  const tenant = await adminTenant();
  if (!isSelfServe(module)) throw new Error("Den funksjonen settes opp av Tuli.");
  const next: TenantModules = { ...tenant.modules };
  const needs = MODULE_RULES.needs[module as keyof typeof MODULE_RULES.needs];
  if (on && needs && !next[needs]) throw new Error("Slå på nettbutikken først.");
  if (!on && module === MODULE_RULES.follows.booking && next.booking) throw new Error("Behandlinger følger med booking. Slå av booking først.");
  if (on) next[module] = true;
  else delete next[module];
  if (next.booking) next[MODULE_RULES.follows.booking] = true;
  // What only works inside a function that is now off goes off with it
  for (const [m, parent] of Object.entries(MODULE_RULES.needs)) if (!next[parent]) delete next[m as keyof TenantModules];
  await prepareSwitchedOn(tenant, next);
  await updateTenant(tenant.id, { modules: next });
  // Only the standard website the owner arranges in the builder gets its section and menu link
  if (on && tenant.createdVia === "registrering") await addToSite(tenant, module);
  refreshSite(tenant.id);
  return next;
}

/**
 * Shows a function that is on to the visitors, or hides it from them while the business builds it
 * («Vis for kundene» on Oversikt, Ryan 2026-11-29; src/proxy.ts and getTenant do the hiding). Returns
 * the functions hidden after.
 */
export async function setSiteVisible(module: string, visible: boolean): Promise<string[]> {
  const tenant = await adminTenant();
  if (!isSelfServe(module)) throw new Error("Den funksjonen settes opp av Tuli.");
  const now = new Set(tenant.settings.hiddenOnSite ?? []);
  if (visible) now.delete(module);
  else now.add(module);
  const hiddenOnSite = [...now].filter((m) => isSelfServe(m));
  await updateTenantSettings(tenant.id, { hiddenOnSite });
  refreshSite(tenant.id);
  return hiddenOnSite;
}

/**
 * A function that is switched on shows on a website the owner has arranged (Ryan 2026-11-22): its
 * section goes on the home page, before Finn oss, and its page in the menu. A website nobody has
 * arranged gets them by itself (defaultBlocks, DEFAULT_NAV). Switched off, both are left out, not
 * deleted, so they are back when it is switched on again. The draft in the editor gets the same.
 */
async function addToSite(tenant: Tenant, module: string): Promise<void> {
  const type = blockOfModule(module);
  if (!type) return;
  const page = BLOCKS[type].page;
  const add = <T extends { content?: SiteContent; nav?: TenantSettings["nav"] }>(site: T): T => ({
    ...site,
    content: site.content?.blocks ? { ...site.content, blocks: withFunctionBlock(site.content.blocks, type) } : site.content,
    nav: site.nav && page && !site.nav.items.some((l) => l.href === page.href) ? { ...site.nav, items: [...site.nav.items, page].slice(0, 8) } : site.nav,
  });
  const s = tenant.settings;
  const live = add({ content: s.content, nav: s.nav });
  await updateTenantSettings(tenant.id, { content: live.content, nav: live.nav, ...(s.siteDraft ? { siteDraft: add(s.siteDraft) } : {}) });
  // The drafts and working copies get it too, so it is not lost when one of them is published
  await changeAllDrafts(tenant.id, add);
}

export interface ModuleRequest {
  module: string;
  status: string;
  createdAt: Date;
}

export async function moduleRequestsOf(): Promise<ModuleRequest[]> {
  const tenant = await getTenant();
  return platformDb()
    .select({ module: moduleRequests.module, status: moduleRequests.status, createdAt: moduleRequests.createdAt })
    .from(moduleRequests)
    .where(eq(moduleRequests.tenantId, tenant.id))
    .orderBy(desc(moduleRequests.createdAt));
}

/** Asks Tuli for a function Tuli sets up with the business (`onRequest` in the manifest). One open request per module. */
export async function requestModule(module: string, by: string, note: string): Promise<string | null> {
  const tenant = await adminTenant();
  if (!isOnRequest(module)) return "Den funksjonen slår dere på selv.";
  if (tenant.modules[module]) return "Funksjonen er allerede på.";
  const db = platformDb();
  const [open] = await db
    .select({ id: moduleRequests.id })
    .from(moduleRequests)
    .where(and(eq(moduleRequests.tenantId, tenant.id), eq(moduleRequests.module, module), eq(moduleRequests.status, "ny")));
  if (open) return "Dere har allerede bedt om dette. Tuli tar kontakt.";
  await db.insert(moduleRequests).values({ tenantId: tenant.id, module, requestedBy: by, note: note.trim().slice(0, 1000) });
  pushToDriftLater("modul", moduleText(tenant.name, definiteName(module), tenant.id));
  await notifyTuli(`${tenant.name} ber om ${definiteName(module)}`, `${tenant.name} (${tenant.id}, org.nr. ${tenant.orgNumber ?? "ukjent"}) ber om ${module}.\nFra: ${by}\n${note.trim()}`);
  return null;
}

/** E-mail to Tuli's own people, with Tuli's key (never a business's) */
async function notifyTuli(subject: string, text: string): Promise<void> {
  const key = process.env.PLATFORM_RESEND_API_KEY;
  const to = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  if (!key || !to.length) {
    console.warn("[self-serve] no PLATFORM_RESEND_API_KEY or PLATFORM_ADMIN_EMAILS; Tuli not e-mailed", { subject });
    return;
  }
  await resendPost("/emails", key, { from: platformFrom("Tuli"), to, subject, text }).catch((error) => console.error("[self-serve] e-mail to Tuli failed", { error: String(error) }));
}

export interface SiteInput {
  content: SiteContent;
  design: SiteDesign;
  nav: TenantSettings["nav"];
  social: TenantSettings["social"];
  themeColor: string;
  logo: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  openingHours: TenantSettings["openingHours"];
  /** Changes to the texts on the functions' own pages (SiteDraft.texts); missing = none */
  texts?: Record<string, string>;
}

/** The photographer of an Unsplash photo, kept only while that photo is the one in use */
function credit(value: PhotoCredit | undefined, image: string | undefined): PhotoCredit | undefined {
  if (!value || !image?.startsWith("https://images.unsplash.com/")) return undefined;
  if (!/^https:\/\/unsplash\.com\/@[\w.-]+$/.test(value.url) || !value.name.trim()) return undefined;
  return { name: value.name.trim().slice(0, 80), url: value.url };
}

/** An address on that service (or its www.), or nothing */
function socialUrl(value: string | undefined, hosts: readonly string[]): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && hosts.some((host) => url.hostname === host || url.hostname === `www.${host}`) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const short = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** A picture the site can show: one uploaded here, or one from Unsplash */
const picture = (value: unknown) => {
  const url = short(value, 500);
  return url.startsWith("https://") || (url.startsWith("/") && !url.startsWith("//")) ? url : undefined;
};

/** A video for the hero: a file, uploaded here (https) or in the site's own files (a path) */
function heroVideo(value: unknown): string | undefined {
  const url = short(value, 500);
  if (/^\/[\w/.-]+\.(mp4|webm|mov)$/i.test(url) && !url.includes("..")) return url;
  return videoSource(url)?.kind === "fil" ? url : undefined;
}

/** The other layouts each kind has (SiteBlock.layout) */
const LAYOUTS: Partial<Record<SiteBlock["type"], NonNullable<SiteBlock["layout"]>[]>> = { omtaler: ["rull"], tekst: ["side", "ingress"], kontakt: ["kort", "kart"], galleri: ["karusell"] };

/** Where the reviews are: a rating out of 5, how many, and a link there (https) */
function cleanSummary(value: unknown): SiteBlock["summary"] {
  const v = value as SiteBlock["summary"] | undefined;
  if (!v || typeof v !== "object") return undefined;
  const rating = Math.round(Number(v.rating) * 10) / 10;
  const count = Math.round(Number(v.count));
  const url = safeHref(v.url);
  if (!(rating >= 1 && rating <= 5) || !(count >= 1 && count < 1_000_000) || !url?.startsWith("https://")) return undefined;
  return { rating, count, url, source: short(v.source, 30) || "Google" };
}

/** The sections as the editor sent them, with only what each kind may have (site-design.ts) */
function cleanBlocks(input: SiteBlock[] | undefined, links: (list: SiteLink[]) => SiteLink[], link: (href: string) => string | null): SiteBlock[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const seen = new Set<string>();
  const singles = new Set<string>();
  const out: SiteBlock[] = [];
  for (const b of input.slice(0, 30)) {
    const kind = b && BLOCKS[b.type];
    if (!kind) continue;
    if (kind.single) {
      if (singles.has(b.type)) continue;
      singles.add(b.type);
    }
    let id = short(b.id, 40).replace(/[^a-z0-9-]/gi, "") || `${b.type}-${out.length}`;
    while (seen.has(id)) id = `${id}-${out.length}`;
    seen.add(id);
    const has = (f: BlockKind["fields"][number]) => kind.fields.includes(f);
    const image = has("image") ? picture(b.image) : undefined;
    out.push({
      id,
      type: b.type,
      on: b.on !== false,
      title: has("title") ? cleanRich(b.title, 200) : undefined,
      text: has("text") ? cleanRich(b.text, 3000) : undefined,
      image,
      imageCredit: credit(b.imageCredit, image),
      imageSide: has("image") && b.imageSide === "hoyre" ? "hoyre" : undefined,
      button: has("button") && b.button ? (([l]) => l && { label: l.label, href: l.href, look: cleanButtonLook(l.look) })(links([b.button])) : undefined,
      items: has("items")
        ? (Array.isArray(b.items) ? b.items : [])
            .slice(0, 8)
            // Empty ones are kept: they are written in on the page in the builder (visitors do not see them)
            .map((i) => ({
              title: cleanRich(i?.title, 240) ?? "",
              text: cleanRich(i?.text, 1000),
              looks: cleanLooks(i?.looks, ["title", "text"]),
              // A review's stars and where it is from (Ryan 2026-11-26)
              rating: b.type === "omtaler" && Number.isInteger(i?.rating) && i.rating! >= 1 && i.rating! <= 5 ? i.rating : undefined,
              meta: b.type === "omtaler" ? short(i?.meta, 80) || undefined : undefined,
            }))
        : undefined,
      // Ryan 2026-11-26 (a customer's home page, for everyone): a small text over the heading, an upright picture
      // with words on it, another layout where the kind has one, the rating, and an address on the page
      eyebrow: short(b.eyebrow, 80) || undefined,
      imageAlt: image ? short(b.imageAlt, 200) || undefined : undefined,
      imageShape: image && (b.imageShape === "staende" || b.imageShape === "bue") ? b.imageShape : undefined,
      imageSize: image && b.imageSize === "stor" ? "stor" : undefined,
      image2: image ? picture(b.image2) : undefined,
      image2Alt: image && b.image2 ? short(b.image2Alt, 200) || undefined : undefined,
      imageCaption: image ? short(b.imageCaption, 80) || undefined : undefined,
      layout: LAYOUTS[b.type]?.includes(b.layout as never) ? b.layout : undefined,
      summary: b.type === "omtaler" ? cleanSummary(b.summary) : undefined,
      anchor: slugify(short(b.anchor, 40)) || undefined,
      edge: b.edge === "bolge" ? "bolge" : undefined,
      flush: b.flush === true ? true : undefined,
      images: has("images") ? (Array.isArray(b.images) ? b.images : []).map(picture).filter((x): x is string => Boolean(x)).slice(0, 16) : undefined,
      // What each picture shows (Ryan 2026-11-26), in the same order
      alts: has("images") && Array.isArray(b.alts) ? b.alts.slice(0, 16).map((a) => short(a, 200)) : undefined,
      bg: isSurface(b.bg) ? b.bg : undefined,
      looks: cleanLooks(b.looks, ["title", "text"]),
      // Every section can have things added under its own content (Ryan 2026-11-23)
      elements: cleanElements(b.elements, link, picture),
      // Its own heading or text hidden from visitors (Ryan 2026-11-24)
      hide: (() => {
        const list = (Array.isArray(b.hide) ? b.hide : []).filter((x): x is "title" | "text" => x === "title" || x === "text");
        return list.length ? [...new Set(list)] : undefined;
      })(),
      columns: cleanColumns(b.columns),
    });
  }
  return out;
}

/** The owner's pages as the editor sent them: a title, a free address each, at most 20 */
function cleanPages(input: SitePage[] | undefined, taken: string[], own: Set<string> = new Set()): SitePage[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: SitePage[] = [];
  for (const p of input.slice(0, 20)) {
    const title = short(p?.title, 80);
    if (!title) continue;
    const wanted = slugify(short(p.slug, 50)) || slugify(title);
    const used = [...taken, ...out.map((x) => x.slug)];
    // A page that is already published at its address keeps it (such as /garden, Ryan 2026-11-27)
    const keeps = own.has(`${short(p.id, 60)}:${wanted}`) && !out.some((x) => x.slug === wanted);
    const slug = !keeps && (used.includes(wanted) || (wanted !== "om-oss" && RESERVED_PAGE_SLUGS.has(wanted))) ? freePageSlug(wanted, used) : wanted;
    out.push({
      id: short(p.id, 60).replace(/[^a-z0-9-]/gi, "") || `side-${slug}`,
      slug,
      title,
      description: short(p.description, 200) || undefined,
      template: short(p.template, 30) || undefined,
      blocks: Array.isArray(p.blocks) ? p.blocks : [],
      looks: cleanLooks(p.looks, ["title", "description"]),
      hideHeader: p.hideHeader === true ? true : undefined,
      image: picture(p.image),
      imageAlt: picture(p.image) ? short(p.imageAlt, 200) || undefined : undefined,
      eyebrow: short(p.eyebrow, 80) || undefined,
    });
  }
  return out;
}

/** What the editor sent, checked: the website as it may be saved, or why not */
async function cleanSite(input: SiteInput, tenant: Tenant): Promise<{ error: string } | { site: SiteDraft }> {
  if (input.themeColor && !/^#[0-9a-f]{6}$/i.test(input.themeColor)) return { error: "Velg en farge." };
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return { error: "E-posten ser ikke riktig ut." };
  // The owner's pages first, so links may go to them
  const oldPages = tenant.modules.pages ? await listPublishedPages() : [];
  const own = new Set((tenant.settings.content?.pages ?? []).map((p) => `${p.id}:${p.slug}`));
  const pages = cleanPages(input.content.pages, oldPages.map((p) => p.slug), own);
  // Links only to pages on the site that exist (the editor offers no others; this is the check)
  const allowed = new Set(linkOptions(tenant.modules, [...oldPages, ...(pages ?? [])]).map((l) => l.href));
  // Or another address (Ryan 2026-11-22): https, e-mail or a phone number
  // A page on the site, also with a section on it («/#sortene», Ryan 2026-11-26)
  const onSite = (href: string) => {
    const [page, section, ...rest] = href.split("#");
    return allowed.has(page) && (section === undefined || (!rest.length && /^[a-z0-9-]{1,40}$/.test(section)));
  };
  const link = (href: string) => (onSite(href) ? href : (() => {
    const safe = safeHref(href);
    return safe && isExternal(safe) ? safe : null;
  })());
  const links = <T extends SiteLink>(list: T[] = []) =>
    list.flatMap((l) => {
      const href = l && l.label?.trim() ? link(l.href) : null;
      return href ? [{ ...l, href, label: l.label.trim().slice(0, 40) }] : [];
    });
  const hero = input.content.hero ?? {};
  // The hero as elements (heroAsElements in site-design.ts, Ryan 2026-11-24): its title is kept as the
  // first heading's words, for the admin's checklist; its own text and buttons are not used then
  const ordered = hero.ordered === true;
  const heroElements = cleanElements(hero.elements, link, picture);
  const firstText = heroElements?.find((e) => e.kind === "tekst" && e.look?.tag === "h1") ?? heroElements?.find((e) => e.kind === "tekst");
  const hide = (v: unknown) => {
    const list = (Array.isArray(v) ? v : []).filter((x): x is "title" | "text" => x === "title" || x === "text");
    return list.length ? [...new Set(list)] : undefined;
  };
  const content: SiteContent = {
    ...input.content,
    hero: {
      ...hero,
      ordered: ordered || undefined,
      title: ordered ? cleanRich(firstText?.kind === "tekst" ? firstText.text : "", 200) : cleanRich(hero.title, 200),
      text: ordered ? undefined : cleanRich(hero.text, 600),
      // Each with its own look, if one was chosen (Ryan 2026-11-24); only what is allowed is kept
      buttons: hero.buttons && !ordered
        ? links(hero.buttons)
            .slice(0, 2)
            .map((l) => ({ label: l.label, href: l.href, variant: l.variant === "fylt" || l.variant === "kant" ? l.variant : undefined, look: cleanButtonLook(l.look) }))
        : undefined,
      imageCredit: credit(hero.imageCredit, hero.image),
      image: picture(hero.image),
      // Ryan 2026-11-26: almost the whole screen, a silent video, its own picture on phones, in the middle
      height: hero.height === "hel" || hero.height === "middels" || hero.height === "liten" ? hero.height : undefined,
      video: heroVideo(hero.video),
      mobileVideo: heroVideo(hero.mobileVideo),
      mobileImage: picture(hero.mobileImage),
      imageAlt: hero.image ? short(hero.imageAlt, 200) || undefined : undefined,
      mobileStack: typeof hero.mobileStack === "string" && /^#[0-9a-f]{6}$/i.test(hero.mobileStack) ? hero.mobileStack : undefined,
      stamp: picture(hero.stamp),
      shade: hero.shade === false ? false : undefined,
      align: hero.align === "midten" ? "midten" : undefined,
      edge: hero.edge === "bolge" ? "bolge" : undefined,
      edgeColor: hero.edge === "bolge" && typeof hero.edgeColor === "string" && /^#[0-9a-f]{6}$/i.test(hero.edgeColor) ? hero.edgeColor : undefined,
      bg: isSurface(hero.bg) ? hero.bg : undefined,
      looks: ordered ? undefined : cleanLooks(hero.looks, ["title", "text"]),
      elements: heroElements,
      columns: cleanColumns(hero.columns),
    },
    about: input.content.about && {
      ...input.content.about,
      title: cleanRich(input.content.about.title, 200),
      text: cleanRich(input.content.about.text, 6000),
      imageCredit: credit(input.content.about.imageCredit, input.content.about.image),
      looks: cleanLooks(input.content.about.looks, ["title", "text"]),
      hide: hide(input.content.about.hide),
    },
    blocks: cleanBlocks(input.content.blocks, links, link),
    pages: pages?.map((p) => ({ ...p, blocks: cleanBlocks(p.blocks, links, link) ?? [] })),
    sections: undefined,
  };
  const nav = input.nav && {
    items: links(input.nav.items).slice(0, 8),
    cta: input.nav.cta ? (links([input.nav.cta])[0] ?? null) : input.nav.cta,
    account: input.nav.account === false ? false : undefined,
    cart: input.nav.cart === false ? false : undefined,
    social: input.nav.social === true ? (true as const) : undefined,
    search: input.nav.search ? links([input.nav.search]).map((l) => ({ label: l.label, href: l.href }))[0] : undefined,
    note: short(input.nav.note, 80) || undefined,
  };
  // The texts on the functions' own pages (Ryan 2026-12-16): only the changes, in the draft until it is
  // published. One of a function that has been switched off since is left out.
  let texts: Record<string, string> | undefined;
  if (input.texts && Object.keys(input.texts).length) {
    const clean = cleanCopy(input.texts, tenant.modules, { skipOthers: true });
    if (typeof clean === "string") return { error: clean };
    texts = { ...clean.set, ...Object.fromEntries(clean.remove.map((key) => [key, ""])) };
    if (!Object.keys(texts).length) texts = undefined;
  }
  const social: NonNullable<SiteDraft["social"]> = {};
  for (const s of SOCIAL) {
    const given = input.social?.[s.key];
    const url = socialUrl(given, s.hosts);
    if (given?.trim() && !url) return { error: `${s.label}-lenken må være en adresse på ${s.hosts[0]}.` };
    if (url) social[s.key] = url;
  }
  return {
    site: {
      content,
      design: {
        ...input.design,
        header: isSurface(input.design.header) ? input.design.header : undefined,
        footer: isSurface(input.design.footer) ? input.design.footer : undefined,
        page: isSurface(input.design.page) ? input.design.page : undefined,
        // The footer's shortcuts, «Bli medlem» and the payment logos (Ryan 2026-11-24)
        footerLinks: input.design.footerLinks ? links(input.design.footerLinks).slice(0, 10).map((l) => ({ label: l.label, href: l.href })) : undefined,
        footerMember: input.design.footerMember === false ? false : undefined,
        footerPayments: input.design.footerPayments === false ? false : undefined,
        footerLogo: picture(input.design.footerLogo),
        footerLinksTitle: short(input.design.footerLinksTitle, 40) || undefined,
        // The layout «Luftig» (luftig.ts), its own shades and the lines under the footer's logo
        layout: input.design.layout === "luftig" || input.design.layout === "rolig" ? input.design.layout : undefined,
        tones: cleanTones(input.design.tones),
        footerText: short(input.design.footerText, 200) || undefined,
        buttonText: input.design.buttonText === "store" ? "store" : undefined,
        logo: input.design.logo === "bred" ? "bred" : undefined,
        // Ryan 2026-11-26 (a customer's): Bodoni headings, Figtree text, a colour for the small texts
        font: input.design.font === "moderne" || input.design.font === "bodoni" ? input.design.font : undefined,
        text: input.design.text === "figtree" ? "figtree" : undefined,
        accent: typeof input.design.accent === "string" && /^#[0-9a-f]{6}$/i.test(input.design.accent) ? input.design.accent : undefined,
      },
      nav,
      social,
      themeColor: input.themeColor,
      logo: input.logo,
      tagline: input.tagline,
      phone: input.phone,
      email: input.email,
      address: input.address,
      openingHours: input.openingHours,
      ...(texts ? { texts } : {}),
    },
  };
}

/** The website as it is published, in the shape of a draft (what the builder opens without one) */
function liveAsDraft(s: TenantSettings): SiteDraft {
  return {
    content: s.content ?? {},
    design: s.design ?? {},
    nav: s.nav,
    social: s.social,
    themeColor: s.brand?.themeColor ?? "",
    logo: s.brand?.logo ?? "",
    tagline: s.brand?.tagline ?? "",
    phone: s.phone,
    email: s.email,
    address: s.address,
    openingHours: s.openingHours,
  };
}

const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * The drafts and this person's working copy, for the builder (Ryan 2026-11-24; drafts.ts). A draft from
 * before there could be several (settings.siteDraft) becomes a named draft, «Utkast», the first time.
 */
export async function builderDrafts(admin: AdminUser): Promise<{ drafts: DraftInfo[]; working: WorkingCopy | null }> {
  const tenant = await siteTenant();
  const fresh = await loadTenantById(tenant.id);
  const legacy = fresh?.settings.siteDraft;
  if (legacy) {
    await createDraft(tenant.id, "Utkast", legacy, "");
    await updateTenantSettings(tenant.id, { siteDraft: null as unknown as undefined });
  }
  const [drafts, working] = await Promise.all([listDrafts(tenant.id), workingCopy(tenant.id, admin.id)]);
  // Opened from a draft that someone has deleted since: from the published website now
  if (working?.basedOn && !drafts.some((d) => d.id === working.basedOn)) working.basedOn = null;
  return { drafts, working };
}

/**
 * While someone works in the builder: what is in it, as their working copy, which their preview shows.
 * Not a draft: nobody else sees it until it is saved (saveNamedDraft). `basedOn` undefined = as it was.
 */
export async function saveSiteDraft(input: SiteInput, admin: AdminUser, basedOn?: string | null): Promise<string | null> {
  const tenant = await siteTenant();
  const cleaned = await cleanSite(input, tenant);
  if ("error" in cleaned) return cleaned.error;
  const from = basedOn !== undefined ? basedOn : ((await workingCopy(tenant.id, admin.id))?.basedOn ?? null);
  await putWorkingCopy(tenant.id, admin.id, { data: cleaned.site, basedOn: from, changed: true }, admin.name);
  return null;
}

/** «Lagre»: what is in the builder over the draft `id`, or as a new draft called `name` */
export async function saveNamedDraft(input: SiteInput, admin: AdminUser, target: { id: string } | { name: string }): Promise<{ id: string } | { error: string }> {
  const tenant = await siteTenant();
  const cleaned = await cleanSite(input, tenant);
  if ("error" in cleaned) return { error: cleaned.error };
  let id: string;
  if ("id" in target) {
    if (!(await updateDraft(tenant.id, target.id, cleaned.site, admin.name))) return { error: "Utkastet finnes ikke lenger. Lagre som et nytt utkast." };
    id = target.id;
  } else {
    const name = cleanName(target.name);
    if (!name) return { error: "Gi utkastet et navn." };
    const made = await createDraft(tenant.id, name, cleaned.site, admin.name);
    if (!made) return { error: `Dere har ${MAX_DRAFTS} utkast. Slett et før dere lager et nytt.` };
    id = made;
  }
  await putWorkingCopy(tenant.id, admin.id, { data: cleaned.site, basedOn: id, changed: false }, admin.name);
  return { id };
}

/** Opens a draft in the builder (null = the published website), instead of what was in it */
export async function openDraft(admin: AdminUser, id: string | null): Promise<string | null> {
  const tenant = await siteTenant();
  const data = id ? await draftData(tenant.id, id) : liveAsDraft((await loadTenantById(tenant.id))?.settings ?? tenant.settings);
  if (!data) return "Utkastet finnes ikke lenger.";
  await putWorkingCopy(tenant.id, admin.id, { data, basedOn: id, changed: false }, admin.name);
  return null;
}

/** «Forkast endringene»: back to the draft it was opened from, or the published website */
export async function discardSiteDraft(admin: AdminUser): Promise<void> {
  const tenant = await siteTenant();
  const working = await workingCopy(tenant.id, admin.id);
  if (!working?.basedOn || (await openDraft(admin, working.basedOn))) await dropWorkingCopy(tenant.id, admin.id);
}

export async function renameSiteDraft(id: string, name: string): Promise<string | null> {
  const tenant = await siteTenant();
  const clean = cleanName(name);
  if (!clean) return "Gi utkastet et navn.";
  await renameDraft(tenant.id, id, clean);
  return null;
}

export async function deleteSiteDraft(id: string): Promise<void> {
  const tenant = await siteTenant();
  await deleteDraft(tenant.id, id);
}

/**
 * Publishes the website as it is in the editor. The person's working copy goes (they now see the
 * website as published); the named drafts stay, for the team to delete when they are done with them.
 */
export async function saveSite(input: SiteInput, admin?: AdminUser): Promise<string | null> {
  const tenant = await siteTenant();
  const cleaned = await cleanSite(input, tenant);
  if ("error" in cleaned) return cleaned.error;
  const site = cleaned.site;
  const s = tenant.settings;
  // The logo and the contact details are the business's own (Innstillinger → Bedriften min, Ryan
  // 2026-11-29): saved there, at once, so publishing the website never writes an older copy over them
  await updateTenantSettings(tenant.id, {
    content: site.content,
    design: site.design,
    nav: site.nav,
    social: site.social,
    brand: { ...(s.brand ?? { logo: "" }), themeColor: site.themeColor || undefined, tagline: site.tagline || undefined },
    siteDraft: null as unknown as undefined,
  });
  // The texts on the functions' own pages: only the ones changed in the builder, so the others stay
  if (site.texts) {
    const { set, remove } = textChanges(site.texts);
    await updateTenantCopy(tenant.id, set, remove);
  }
  if (admin) await dropWorkingCopy(tenant.id, admin.id);
  refreshSite(tenant.id);
  return null;
}

export async function setPublished(published: boolean): Promise<void> {
  const tenant = await selfServeTenant();
  // Only a live business puts its site out (src/lib/live/rules.ts); the actions send it to «Gå live» first
  // From the register: just back from Stripe, the request's copy may not know yet
  if (published && !isLive((await loadTenantById(tenant.id)) ?? tenant)) throw new Error("Gå live først, så kan nettsiden publiseres.");
  await updateTenant(tenant.id, { sitePublished: published });
  refreshSite(tenant.id);
}

/**
 * The organisation number for a business that signed up without one. Checked in Enhetsregisteret
 * like at sign-up (active, and not already a business at Tuli); the legal name follows the number,
 * the address only when the business had none. Set once: a change after that goes through Tuli.
 */
export async function setOrgNumber(input: string): Promise<string | null> {
  const tenant = await selfServeTenant();
  if (tenant.orgNumber) return "Organisasjonsnummeret er lagt inn. Ta kontakt med Tuli for å endre det.";
  const found = await companyFromRegister(input);
  if ("error" in found) return found.error;
  const { company } = found;
  try {
    await updateTenant(tenant.id, { orgNumber: company.orgNumber });
  } catch {
    // The unique index: another business got the number in the meantime
    return "Bedriften har allerede en konto hos Tuli. Ta kontakt med Tuli.";
  }
  await updateTenantSettings(tenant.id, {
    orgNumber: company.orgNumber,
    companyName: company.name,
    ...(tenant.settings.address ? {} : { address: company.address }),
  });
  refreshSite(tenant.id);
  return null;
}

/**
 * Om oss on or off (Ryan 2026-11-29). Off, the page answers 404 and the links to it go (modules.ts); its
 * text is kept, so switching it on again brings it back as it was.
 */
export async function setAboutPage(on: boolean): Promise<void> {
  const tenant = await siteTenant();
  const modules = { ...tenant.modules };
  delete modules.about;
  await updateTenant(tenant.id, { modules: on ? modules : { ...modules, about: false } });
  refreshSite(tenant.id);
}

export interface BusinessInput {
  /** The name the customers see (the tenant's name: the site, e-mails, receipts) */
  name: string;
  phone: string;
  email: string;
  address: string;
  /** «Mandag–fredag: 09–17», one line each */
  openingHours: string;
  logo: string;
  icon: string;
}

/**
 * Innstillinger → Bedriften min (Ryan 2026-11-29): the business's own details, in one place, used
 * wherever they belong (the website's header, contact and footer, e-mails, receipts, the browser tab).
 * Saved at once, not as part of a website draft. Only for a business that signed up itself; the
 * organisation number has its own step (setOrgNumber), and the legal name follows it.
 */
export async function saveBusiness(input: BusinessInput): Promise<string | null> {
  const tenant = await selfServeTenant();
  const name = cleanName(String(input.name ?? ""));
  if (!name) return "Skriv navnet på bedriften.";
  const phone = short(input.phone, 30);
  const email = short(input.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "E-posten ser ikke riktig ut.";
  const address = short(input.address, 200);
  const hours = String(input.openingHours ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10)
    .map((l) => {
      const [days, ...rest] = l.split(":");
      return { days: days.trim().slice(0, 60), hours: rest.join(":").trim().slice(0, 60), schema: "" };
    });
  if (hours.some((h) => !h.days || !h.hours)) return "Skriv åpningstidene som «Mandag–fredag: 09–17», én per linje.";
  const logo = input.logo ? picture(input.logo) : "";
  const icon = input.icon ? picture(input.icon) : undefined;
  if (logo === undefined || (input.icon && !icon)) return "Bildet kunne ikke brukes. Last det opp på nytt.";
  const s = tenant.settings;
  if (name !== tenant.name) await updateTenant(tenant.id, { name });
  await updateTenantSettings(tenant.id, {
    phone,
    email,
    address,
    openingHours: hours,
    // A new icon replaces the home screen icon too, so the two never show different pictures
    brand: { ...(s.brand ?? { logo: "" }), logo, icon, appleIcon: icon === s.brand?.icon ? s.brand?.appleIcon : undefined },
  });
  refreshSite(tenant.id);
  return null;
}

export const selfServeModules = SELF_SERVE_MODULES;
export { isSelfServe };

/**
 * How the web shop shows its products (Admin → Nettside → Butikken, Ryan 2026-11-26), checked: on or off
 * for each part, and short texts. Shown at once, without a draft (it is not part of the builder).
 */
/** A link to a page on the site with its words, or nothing */
function crumb(value: unknown): SiteLink | undefined {
  const v = value as SiteLink | undefined;
  const href = safeHref(v?.href);
  const label = short(v?.label, 40);
  return href && label && href.startsWith("/") ? { label, href } : undefined;
}

export function cleanShopLook(value: unknown): ShopLook | undefined {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const line = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const pairs = (Array.isArray(v.details) ? v.details : [])
    .map((d) => ({ label: line((d as { label?: unknown })?.label, 40), value: line((d as { value?: unknown })?.value, 300) }))
    .filter((d) => d.label && d.value)
    .slice(0, 8);
  const promises = Array.isArray(v.promises) ? v.promises.map((p) => line(p, 160)).filter(Boolean).slice(0, 6) : undefined;
  const look: ShopLook = {
    colours: v.colours === true ? true : undefined,
    buyOnCard: v.buyOnCard === true ? true : undefined,
    title: line(v.title, 80) || undefined,
    eyebrow: line(v.eyebrow, 60) || undefined,
    noFilters: v.noFilters === true ? true : undefined,
    intro: line(v.intro, 300) || undefined,
    productText: typeof v.productText === "string" ? v.productText.trim().slice(0, 1500) || undefined : undefined,
    details: pairs.length ? pairs : undefined,
    fine: line(v.fine, 300) || undefined,
    next: v.next === true ? true : undefined,
    nextLabel: line(v.nextLabel, 40) || undefined,
    crumb: crumb(v.crumb),
    promises,
  };
  return Object.values(look).some((x) => x !== undefined) ? look : undefined;
}

export async function saveShopLook(input: unknown): Promise<string | null> {
  const tenant = await siteTenant();
  if (!tenant.modules.shop) return "Nettbutikken er ikke slått på.";
  await updateTenantSettings(tenant.id, { shopLook: cleanShopLook(input) ?? (null as unknown as undefined) });
  refreshSite(tenant.id);
  return null;
}
