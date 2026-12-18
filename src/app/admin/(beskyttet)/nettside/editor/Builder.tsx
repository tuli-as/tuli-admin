"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/admin/Link";
import { ArrowLeft, Building2, Check, ChevronDown, CloudUpload, ExternalLink, FileCog, FilePlus2, Files, Loader2, MousePointerClick, Palette, Pencil, Plus, ShoppingBag, Trash2, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BLOCKS, DEFAULT_FOOTER_LINKS, pageFromTemplate, slugify, SOCIAL, type PageTemplate } from "@/lib/tenant/site-design";
import type { BlockType, ShopLook, SiteBlock, SiteElement, SiteLink, SitePage, SiteTones, TextLook, TextLooks } from "@/lib/tenant/types";
import { cleanTones } from "@/lib/tenant/luftig";
import { safeHref } from "@/lib/tenant/rich-text";
import ImageManager from "@/components/admin/ImageManager";
import { inputClass } from "@/components/admin/form-styles";
import { deleteDraftAction, discardDraftAction, openDraftAction, publishBuilder, renameDraftAction, saveBuilderDraft, saveNamedDraftAction, type BuilderSite } from "../actions";
import type { DraftInfo } from "@/lib/tenant/drafts";
import SitePreview, { answerLink, highlightBlock, refreshPreview, sendDraft, setPreviewMode, showPage, SITE_EVENT, siteSaved, type PreviewEvent } from "../SitePreview";
import { Field, LinkList, LinkPicker, Segmented, SurfacePicker, scrollIntoPanel } from "./controls";
import PagePicker from "./PagePicker";
import ShopLookForm from "../butikk/ShopLookForm";
import TextsForm, { type TextsPage } from "./TextsForm";
import { AddElementDialog, ElementFields, newElement, VideoField } from "./elements";
import { AddSectionDialog, BlockFields, newBlock } from "./sections";
import UnsplashPicker from "./UnsplashPicker";

type Panel = { kind: "stil" | "header" | "hero" | "footer" | "kontakt" | "om-oss" | "side" | "butikk" } | { kind: "seksjon"; id: string } | { kind: "tekster"; id: string } | null;

const PANEL_TITLES = { stil: "Stil", header: "Header og meny", hero: "Hero", footer: "Footer", kontakt: "Kontakt", "om-oss": "Om oss", butikk: "Nettbutikken", side: "Siden", seksjon: "Seksjon", tekster: "Tekstene" } as const;

/**
 * The template's own pages beside Forsiden and Mine sider (Ryan 2026-11-29): Om oss is a page of its own,
 * and the web shop's look is edited here too, with the shop beside it. Their id in the page picker, and
 * where the preview goes.
 */
const OWN_PAGES = { "om-oss": "/om-oss", butikk: "/produkter" } as const;
type OwnPage = keyof typeof OWN_PAGES;
const isOwnPage = (id: string): id is OwnPage => id in OWN_PAGES;

/** What a click in the preview opens */
const FIELD_PANELS: Record<string, "stil" | "header" | "hero" | "footer" | "kontakt" | "om-oss" | "side"> = {
  heroImage: "hero",
  heroButtons: "hero",
  header: "header",
  nav: "header",
  navCta: "header",
  footer: "footer",
  social: "footer",
  tagline: "footer",
  offers: "om-oss",
  openingHours: "kontakt",
  phone: "kontakt",
  email: "kontakt",
  address: "kontakt",
};

/**
 * The website builder (Ryan 2026-11-22): the website fills the page and is edited where it is.
 *
 * - At the top: the page being edited (and «+» for a new one), «Rediger» or «Test», the look of the site,
 *   the header and the footer, and «Lagre utkast» and «Publiser» with the state of the website.
 * - In «Rediger», texts are written on the page; a section has a toolbar when the pointer is over it
 *   (move, settings, hide, delete) and a «+» above and below. Settings that are more than a text open in
 *   a panel over the website, only while they are needed.
 * - Drafts (Ryan 2026-11-24, src/lib/tenant/drafts.ts): what is in the builder is this person's working
 *   copy, kept a moment after a change so their preview can be drawn from it (and nothing is lost on a
 *   reload), but it is not a draft. «Lagre» saves it over the draft that is open, or as a new one with a
 *   name; the team sees the named drafts and can open them, so several can be weighed. Nothing is on
 *   the website before «Publiser».
 */
export default function Builder({
  initial,
  drafts,
  basedOn,
  links,
  available,
  hasDraft,
  published,
  businessLive = true,
  unsplash,
  canMakePages,
  features,
  startPage,
  startNew,
  host,
  shopLook,
  startTemplate,
  startSection,
  startPanel,
  aboutPage = true,
  startDraft,
  texts = [],
}: {
  /** The pages of the functions with texts the business writes itself (Gavekort, Kundeklubb …), in the page picker */
  texts?: TextsPage[];
  /** A draft to open (from Nettside → Utkast), when it is not the one open already */
  startDraft?: string;
  /** Om oss is on (it can be switched off on Nettside): only then is it in the page picker */
  aboutPage?: boolean;
  /** With startNew: the template chosen in «Ny side» */
  startTemplate?: string;
  /** A section of the home page to open, added first when it is not there (a function's, from Nettside) */
  startSection?: string;
  /** The header or the footer, opened at once (to put a page in the menu) */
  startPanel?: "header" | "footer";
  /** The web shop's look (Nettbutikken in the page picker); missing when the shop is off */
  shopLook?: ShopLook;
  initial: BuilderSite;
  /** The team's named drafts, the newest first */
  drafts: DraftInfo[];
  /** The draft that is open (null = the published website) */
  basedOn: string | null;
  links: SiteLink[];
  available: BlockType[];
  hasDraft: boolean;
  published: boolean;
  /** The business has gone live (or is not billed): publishing the first time needs it (src/lib/live/gate.ts) */
  businessLive?: boolean;
  unsplash: boolean;
  canMakePages: boolean;
  features: { account: boolean; cart: boolean };
  startPage?: string;
  startNew?: boolean;
  host: string;
}) {
  const router = useRouter();
  const [site, setSite] = useState(initial);
  const [current, setCurrent] = useState(
    () =>
      initial.content.pages?.find((p) => p.slug === startPage)?.id ??
      (startPage && ((isOwnPage(startPage) && (startPage === "butikk" ? shopLook : aboutPage)) || texts.some((t) => t.id === startPage)) ? startPage : "forside")
  );
  const [editing, setEditing] = useState(true);
  const [panel, setPanelState] = useState<Panel>(null);
  const [adding, setAdding] = useState<number | null>(null);
  // «Legg til» in a section's toolbar, or the «+» on an element: the section («hero» for the hero), and
  // where (after that element; null = first; missing = last); «Lenke» in the text toolbar: where it goes now
  const [addingTo, setAddingTo] = useState<{ id: string; after?: string | null } | null>(null);
  const [linking, setLinking] = useState<{ href: string } | null>(null);
  const pages = site.content.pages ?? [];
  const page = pages.find((p) => p.id === current);
  const blocks = page ? page.blocks : (site.content.blocks ?? []);
  const theme = site.themeColor || "#287351";
  const options = [...links, ...pages.filter((p) => p.slug !== "om-oss").map((p) => ({ label: p.title, href: `/${p.slug}` }))].filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i);

  // ---- Saving: the working copy a moment after a change (for the preview); «Lagre» to a draft; «Publiser»
  const [draft, setDraft] = useState<"" | "lagrer" | "lagret" | "feil">("");
  // The draft that is open, and its name (known at once, also for a new one before the list is fresh)
  const [base, setBase] = useState(basedOn);
  const baseRef = useRef(base);
  baseRef.current = base;
  const [baseName, setBaseName] = useState(() => drafts.find((d) => d.id === basedOn)?.name ?? "");
  const [naming, setNaming] = useState<{ id?: string; name: string } | null>(null);
  // Ryan 2026-11-27: so editing feels safe, the builder starts by asking for a draft to work in (a new
  // one, or one the team has), when nothing is open and nothing is unsaved; and «Publiser» asks first
  // Not before the website is published: nobody sees it yet, so the draft would only be one more step (simulering 2026-11-28)
  const [starting, setStarting] = useState(!basedOn && !hasDraft && published);
  // The builder is only on wide screens (rediger/page.tsx, Ryan 2026-12-16): its dialogs open over the whole
  // page, so on a phone they would lie over the message that says to use a larger screen
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const follow = () => setWide(query.matches);
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const leaving = useRef(false);
  const [unpublished, setUnpublished] = useState(hasDraft || basedOn !== null);
  const [live, setLive] = useState(published);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState<{ ok?: string; error?: string } | null>(null);
  const latest = useRef(site);
  latest.current = site;
  const timer = useRef<number | undefined>(undefined);
  // Changes not saved in a draft: «Lagre» is orange until they are, green after
  const [dirty, setDirty] = useState(hasDraft);
  const changes = useRef(0);
  const busy = useRef(false);
  const again = useRef(false);
  const redraw = useRef(false);
  const showAfter = useRef<string | null>(null);
  const keep = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    do {
      again.current = false;
      const andRedraw = redraw.current;
      redraw.current = false;
      setDraft("lagrer");
      const at = changes.current;
      const result = await saveBuilderDraft(latest.current, baseRef.current).catch(() => ({ error: "Forhåndsvisningen ble ikke oppdatert. Prøv igjen." }));
      setDraft(result.error ? "feil" : "");
      void at;
      if (result.error) setMessage({ error: result.error });
      else if (showAfter.current) {
        showPage(showAfter.current);
        showAfter.current = null;
      } else if (andRedraw) refreshPreview();
    } while (again.current);
    busy.current = false;
  }, []);
  /** A change: saved as a draft soon; `redrawPreview` when the preview cannot show it by itself */
  const change = useCallback(
    (next: (s: BuilderSite) => BuilderSite, redrawPreview = true) => {
      setSite((s) => next(s));
      changes.current++;
      setDirty(true);
      setUnpublished(true);
      setMessage(null);
      if (redrawPreview) redraw.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void keep(), 600);
    },
    [keep]
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Leaving with changes that are not saved: the browser asks first (not when the builder itself reloads)
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [dirty]);

  /** Waits for the working copy that is on its way, so it does not land after a save */
  const settle = async () => {
    window.clearTimeout(timer.current);
    while (busy.current) await new Promise((r) => window.setTimeout(r, 50));
  };
  /** «Lagre»: over the draft that is open; without one, it asks for a name first */
  const saveTo = async (target: { id: string } | { name: string }) => {
    await settle();
    setSaving(true);
    setMessage(null);
    const result = await saveNamedDraftAction(latest.current, target).catch(() => ({ error: "Utkastet ble ikke lagret. Prøv igjen." }) as { id?: string; error?: string });
    setSaving(false);
    if (result.error || !result.id) return setMessage({ error: result.error ?? "Utkastet ble ikke lagret." });
    const name = "name" in target ? target.name.trim() : baseName;
    setBase(result.id);
    setBaseName(name);
    setDirty(false);
    setUnpublished(true);
    setMessage({ ok: `Lagret i «${name}». Det vises ikke på nettsiden før dere publiserer.` });
    router.refresh();
  };
  const saveNow = () => (base ? void saveTo({ id: base }) : setNaming({ name: newDraftName() }));
  /** Opens a draft (null = the published website) in the builder, instead of what is in it */
  const open = async (id: string | null) => {
    if (dirty && !window.confirm("Endringene som ikke er lagret, går tapt. Åpne likevel?")) return;
    await settle();
    const result = await openDraftAction(id);
    if (result.error) return setMessage({ error: result.error });
    leaving.current = true;
    window.location.reload();
  };
  // «Åpne» on a draft under Nettside → Utkast: opened once; after the reload it is the one that is open
  useEffect(() => {
    if (startDraft && startDraft !== basedOn && drafts.some((d) => d.id === startDraft) && window.matchMedia("(min-width: 1024px)").matches) void open(startDraft);
    // Only on the way in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const publish = async () => {
    setConfirming(false);
    await settle();
    setPublishing(true);
    setMessage(null);
    const result = await publishBuilder(latest.current, !live).catch(() => ({ error: "Kunne ikke publisere. Prøv igjen." }) as { ok?: string; error?: string });
    setPublishing(false);
    if (result.error) return setMessage({ error: result.error });
    setMessage({ ok: result.ok });
    setUnpublished(false);
    setDirty(false);
    setDraft("");
    // The published website is what is open now; the drafts stay until the team deletes them
    setBase(null);
    setBaseName("");
    setLive(true);
    // The texts are on the website now (router.refresh brings them as the published ones)
    setSite((s) => ({ ...s, texts: {} }));
    siteSaved();
    router.refresh();
  };

  // ---- Pieces of the website
  const setContent = (patch: Partial<BuilderSite["content"]>, redrawPreview = true) => change((s) => ({ ...s, content: { ...s.content, ...patch } }), redrawPreview);
  const setHero = (patch: Partial<NonNullable<BuilderSite["content"]["hero"]>>, redrawPreview = true) =>
    change((s) => ({ ...s, content: { ...s.content, hero: { ...s.content.hero, ...patch } } }), redrawPreview);
  const setAbout = (patch: Partial<NonNullable<BuilderSite["content"]["about"]>>, redrawPreview = true) =>
    change((s) => ({ ...s, content: { ...s.content, about: { ...s.content.about, ...patch } } }), redrawPreview);
  const setDesign = (patch: Partial<BuilderSite["design"]>) => change((s) => ({ ...s, design: { ...s.design, ...patch } }));
  /** A text on a function's own page (TextsForm): kept as a change only while it differs from the published one */
  const setText = (key: string, value: string, published: string) =>
    change((s) => {
      const { [key]: _old, ...rest } = s.texts ?? {};
      void _old;
      return { ...s, texts: value === published ? rest : { ...rest, [key]: value } };
    });
  /** The layout «Luftig» and its own shades (luftig.ts): one set to undefined follows the site's colours again */
  const airy = site.design.layout === "luftig";
  const menuColour = site.design.tones?.menu ?? (site.content.hero?.image && site.content.hero.mobileStack) ?? theme;
  const setTones = (patch: SiteTones) => change((s) => ({ ...s, design: { ...s.design, tones: cleanTones({ ...s.design.tones, ...patch }) } }));
  const setNav = (patch: Partial<NonNullable<BuilderSite["nav"]>>) => change((s) => ({ ...s, nav: { items: [], ...s.nav, ...patch } }));
  const setPages = (fn: (pages: SitePage[]) => SitePage[], redrawPreview = true) => change((s) => ({ ...s, content: { ...s.content, pages: fn(s.content.pages ?? []) } }), redrawPreview);
  const setPage = (patch: Partial<SitePage>, redrawPreview = true) => setPages((list) => list.map((p) => (p.id === current ? { ...p, ...patch } : p)), redrawPreview);
  /** The sections of the page being edited */
  // From the newest state, so changes that come close together (a text and its look) all stay
  const setBlocks = (fn: (list: SiteBlock[]) => SiteBlock[], redrawPreview = true) =>
    page
      ? setPages((list) => list.map((p) => (p.id === current ? { ...p, blocks: fn(p.blocks) } : p)), redrawPreview)
      : change((s) => ({ ...s, content: { ...s.content, blocks: fn(s.content.blocks ?? []) } }), redrawPreview);
  const setBlock = (id: string, patch: Partial<SiteBlock>, redrawPreview = true) => setBlocks((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)), redrawPreview);
  const setElement = (id: string, el: string, fn: (e: SiteElement) => SiteElement, redrawPreview = true) =>
    id === "hero"
      ? change((s) => ({ ...s, content: { ...s.content, hero: { ...s.content.hero, elements: (s.content.hero?.elements ?? []).map((x) => (x.id === el ? fn(x) : x)) } } }), redrawPreview)
      : setBlocks((list) => list.map((b) => (b.id === id ? { ...b, elements: (b.elements ?? []).map((x) => (x.id === el ? fn(x) : x)) } : b)), redrawPreview);

  // «Legg inn logo og farge» in Kom i gang links to #utseende: open the panel with the logo and the colour
  useEffect(() => {
    if (window.location.hash === "#utseende") setPanelState({ kind: "stil" });
  }, []);

  const setPanel = (next: Panel) => {
    setPanelState(next);
    highlightBlock(next?.kind === "seksjon" ? next.id : next?.kind === "hero" || next?.kind === "header" || next?.kind === "footer" ? next.kind : null);
  };

  // ---- What the owner does in the preview
  const onEvent = useRef<(e: PreviewEvent) => void>(() => {});
  onEvent.current = (e: PreviewEvent) => {
    if (e.type === "tekst") {
      // Shows on the page already: saved, not drawn again
      const [where, id, field] = e.path.split(":");
      if (where === "hero" && (id === "title" || id === "text")) setHero({ [id]: e.value }, false);
      else if (where === "about" && (id === "title" || id === "text")) setAbout({ [id]: e.value }, false);
      else if (where === "page" && page && (id === "title" || id === "description")) setPage({ [id]: e.value }, false);
      else if (where === "site" && id === "tagline") change((s) => ({ ...s, tagline: e.value }), false);
      else if (where === "block" && id && field) {
        const m = /^items\.(\d+)\.(title|text|meta)$/.exec(field);
        // A card's parts, and a list's points (Ryan 2026-11-26)
        const el = /^el\.([\w-]+)(?:\.(title|text|cta|subtitle|more)|\.items\.(\d+)\.(title|text))?$/.exec(field);
        if (m) {
          const n = Number(m[1]);
          setBlocks((list) => list.map((b) => (b.id === id ? { ...b, items: (b.items ?? []).map((it, i) => (i === n ? { ...it, [m[2]]: e.value } : it)) } : b)), false);
        } else if (el) {
          const part = el[2];
          const point = el[3] ? Number(el[3]) : -1;
          setElement(
            id,
            el[1],
            (x) =>
              x.kind === "liste" && point >= 0
                ? { ...x, items: x.items.map((it, i) => (i === point ? { ...it, [el[4]]: e.value } : it)) }
                : x.kind === "tekst"
                  ? { ...x, text: e.value }
                  : x.kind === "knapp"
                    ? { ...x, label: e.value }
                    : x.kind === "kort" && part
                      ? { ...x, [part]: e.value }
                      : x,
            false
          );
        } else if (field === "title" || field === "text" || field === "eyebrow" || field === "imageCaption") setBlock(id, { [field]: e.value }, false);
      }
      return;
    }
    if (e.type === "stil") {
      // Shows on the page already (PreviewBridge set it): saved, not drawn again; a heading is drawn again
      const l = e.look;
      const look: TextLook | undefined = l.font || l.size || l.align || l.color || l.tag ? { font: l.font, size: l.size, align: l.align, color: l.color, tag: l.tag } : undefined;
      const redraw = e.redraw === true;
      const put = (looks: TextLooks | undefined, f: string): TextLooks => ({ ...looks, [f]: look });
      const [where, id, field] = e.path.split(":");
      if (where === "hero") change((s) => ({ ...s, content: { ...s.content, hero: { ...s.content.hero, looks: put(s.content.hero?.looks, id) } } }), redraw);
      else if (where === "about") change((s) => ({ ...s, content: { ...s.content, about: { ...s.content.about, looks: put(s.content.about?.looks, id) } } }), redraw);
      else if (where === "page" && page) setPages((list) => list.map((p) => (p.id === current ? { ...p, looks: put(p.looks, id) } : p)), redraw);
      else if (where === "block" && id && field) {
        const m = /^items\.(\d+)\.(title|text)$/.exec(field);
        const el = /^el\.([\w-]+)(?:\.(title|text))?$/.exec(field);
        if (m) setBlocks((list) => list.map((b) => (b.id === id ? { ...b, items: (b.items ?? []).map((it, i) => (i === Number(m[1]) ? { ...it, looks: put(it.looks, m[2]) } : it)) } : b)), redraw);
        // The text toolbar does not know «logo» and the line before a small text (TextLook): they are kept
        else if (el) setElement(id, el[1], (x) => (x.kind === "tekst" ? { ...x, look: x.look?.logo || x.look?.line ? { ...look, ...(x.look.logo ? { logo: true as const } : {}), ...(x.look.line ? { line: true as const } : {}) } : look } : x.kind === "kort" && el[2] ? { ...x, looks: put(x.looks, el[2]) } : x), redraw);
        else setBlocks((list) => list.map((b) => (b.id === id ? { ...b, looks: put(b.looks, field) } : b)), redraw);
      }
      return;
    }
    if (e.type === "lenke") return setLinking({ href: e.href });
    if (e.type === "nytt-element") return setAddingTo({ id: e.id, after: e.after });
    if (e.type === "element-handling") {
      // A section's own heading or text: shown or hidden for visitors (Ryan 2026-11-24)
      const own = /^egen:(?:block:([\w-]+)|(about)):(title|text)$/.exec(e.el);
      if (own) {
        if (e.action !== "skjul") return;
        const field = own[3] as "title" | "text";
        const flip = (list: ("title" | "text")[] | undefined) => {
          const next = list?.includes(field) ? list.filter((f) => f !== field) : [...(list ?? []), field];
          return next.length ? next : undefined;
        };
        if (own[2]) setAbout({ hide: flip(site.content.about?.hide) });
        else setBlocks((list) => list.map((b) => (b.id === own[1] ? { ...b, hide: flip(b.hide) } : b)));
        return;
      }
      if (e.action === "innstillinger") {
        setPanel(e.id === "hero" ? { kind: "hero" } : { kind: "seksjon", id: e.id });
        window.setTimeout(() => document.getElementById(`element-${e.el}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
        return;
      }
      const list = (e.id === "hero" ? site.content.hero?.elements : blocks.find((b) => b.id === e.id)?.elements) ?? [];
      const i = list.findIndex((x) => x.id === e.el);
      if (i === -1) return;
      const next = e.action === "slett" ? list.filter((x) => x.id !== e.el) : e.action === "opp" && i > 0 ? swap(list, i, i - 1) : e.action === "ned" && i < list.length - 1 ? swap(list, i, i + 1) : null;
      if (!next) return;
      if (e.id === "hero") setHero({ elements: next });
      else setBlock(e.id, { elements: next });
      return;
    }
    if (e.type === "element") {
      setPanel(e.id === "hero" ? { kind: "hero" } : { kind: "seksjon", id: e.id });
      window.setTimeout(() => document.getElementById(`element-${e.el}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
      return;
    }
    if (e.type === "velg") return setPanel({ kind: "seksjon", id: e.id });
    if (e.type === "felt") {
      const kind = FIELD_PANELS[e.field];
      if (kind) setPanel({ kind });
      // A button in the hero: straight to the buttons and their look
      if (e.field === "heroButtons")
        window.setTimeout(() => {
          const el = document.getElementById("toppknapper");
          if (el) scrollIntoPanel(el, "nearest");
        }, 80);
      return;
    }
    if (e.type === "seksjon") {
      if (e.id === "header" || e.id === "footer") {
        if (e.action === "innstillinger") setPanel({ kind: e.id });
        return;
      }
      if (e.id === "hero") {
        if (e.action === "innstillinger") setPanel({ kind: "hero" });
        if (e.action === "innhold") setAddingTo({ id: "hero" });
        if (e.action === "legg-til-etter") setAdding(0);
        return;
      }
      const at = blocks.findIndex((b) => b.id === e.id);
      if (at === -1) return;
      const b = blocks[at];
      if (e.action === "innstillinger") setPanel({ kind: "seksjon", id: b.id });
      if (e.action === "innhold") setAddingTo({ id: b.id });
      if (e.action === "legg-til-for") setAdding(at);
      if (e.action === "legg-til-etter") setAdding(at + 1);
      if (e.action === "skjul") setBlock(b.id, { on: !b.on });
      if (e.action === "opp" && at > 0) setBlocks((list) => swap(list, at, at - 1));
      if (e.action === "ned" && at < blocks.length - 1) setBlocks((list) => swap(list, at, at + 1));
      if (e.action === "slett" && window.confirm("Slette denne seksjonen?")) {
        setBlocks((list) => list.filter((x) => x.id !== b.id));
        if (panel?.kind === "seksjon" && panel.id === b.id) setPanel(null);
      }
    }
  };
  useEffect(() => {
    const listen = (e: Event) => onEvent.current((e as CustomEvent<PreviewEvent>).detail);
    window.addEventListener(SITE_EVENT, listen);
    return () => window.removeEventListener(SITE_EVENT, listen);
  }, []);

  // ---- Pages
  const select = (id: string) => {
    setCurrent(id);
    const own = texts.find((t) => t.id === id);
    setPanel(id === "butikk" ? { kind: "butikk" } : own ? { kind: "tekster", id } : null);
    const p = pages.find((x) => x.id === id);
    showPage(p ? `/${p.slug}` : isOwnPage(id) ? OWN_PAGES[id] : own ? own.href : "/");
  };
  useEffect(() => {
    if (page) showPage(`/${page.slug}`);
    if (isOwnPage(current)) {
      showPage(OWN_PAGES[current]);
      if (current === "butikk") setPanelState({ kind: "butikk" });
    }
    const own = texts.find((t) => t.id === current);
    if (own) {
      showPage(own.href);
      setPanelState({ kind: "tekster", id: own.id });
    }
    if (startPanel) setPanel({ kind: startPanel });
    // A section on the home page: opened, and added before Finn oss when it is not there
    const type = startSection as BlockType | undefined;
    if (current === "forside" && type && type in BLOCKS && available.includes(type)) {
      const there = blocks.find((b) => b.type === type && (BLOCKS[type].single || !BLOCKS[type].fields.length));
      if (there) {
        if (!there.on) setBlock(there.id, { on: true });
        setPanel({ kind: "seksjon", id: there.id });
      } else {
        const made = newBlock(type, blocks);
        setBlocks((list) => {
          const at = list.findIndex((b) => b.type === "kontakt");
          const next = [...list];
          next.splice(at === -1 ? next.length : at, 0, made);
          return next;
        });
        setPanel({ kind: "seksjon", id: made.id });
      }
    }
    // Only the page opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const createPage = (template: PageTemplate, title: string) => {
    const made = pageFromTemplate(template, title, pages.map((p) => p.slug));
    showAfter.current = `/${made.slug}`;
    change((s) => ({
      ...s,
      content: { ...s.content, pages: [...(s.content.pages ?? []), made] },
      nav: made.slug !== "om-oss" && !(s.nav?.items ?? []).some((l) => l.href === `/${made.slug}`) ? { items: [...(s.nav?.items ?? []), { label: made.title, href: `/${made.slug}` }].slice(0, 8), ...rest(s.nav) } : s.nav,
    }));
    setCurrent(made.id);
    setPanel(null);
  };

  const toggleMode = (edit: boolean) => {
    setEditing(edit);
    setPreviewMode(edit);
    if (!edit) setPanel(null);
  };

  const block = panel?.kind === "seksjon" ? blocks.find((b) => b.id === panel.id) : undefined;
  const area = cn(inputClass, "h-auto py-2 text-sm");
  const field = cn(inputClass, "h-9 text-sm");
  const statusText =
    publishing ? "Publiserer …"
    : saving ? "Lagrer …"
    : message?.error || draft === "feil" ? (message?.error ?? "Forhåndsvisningen ble ikke oppdatert.")
    : message?.ok ? message.ok
    : dirty ? "Endringer som ikke er lagret"
    : !live ? "Nettsiden er ikke publisert"
    : base ? "Utkastet er lagret, ikke publisert"
    : unpublished ? "Ikke publisert"
    : "Alt er publisert";

  return (
    <div className="flex h-full min-h-[30rem] flex-col gap-3 lg:-mt-6">
      {/* The toolbar: on one line however wide the admin menu is (Ryan 2026-11-24). It follows its own
          width (a container), not the screen's: where there is little room, only the icons show, with
          the names as tooltips. */}
      <div className="@container/verktoy">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin/nettside" title="Tilbake til Nettside" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> <span className="sr-only @min-[1040px]/verktoy:not-sr-only">Nettside</span>
        </Link>
        <div className="w-40 shrink-0 @min-[940px]/verktoy:w-52">
          <PagePicker
            pages={pages}
            current={current}
            onSelect={select}
            onCreate={createPage}
            canCreate={canMakePages}
            startNew={startNew}
            startTemplate={startTemplate}
            compact
            // An Om oss made in Mine sider takes the template's place, so it is in the list already
            fixed={[...(!aboutPage || pages.some((p) => p.slug === "om-oss") ? [] : [{ id: "om-oss", label: "Om oss" }]), ...(shopLook ? [{ id: "butikk", label: "Nettbutikken" }] : []), ...texts.map((t) => ({ id: t.id, label: t.label }))]}
          />
        </div>
        {page && (
          <ToolButton onClick={() => setPanel({ kind: "side" })} active={panel?.kind === "side"} icon={FileCog}>
            Siden
          </ToolButton>
        )}
        {current === "om-oss" && (
          <ToolButton onClick={() => setPanel(panel?.kind === "om-oss" ? null : { kind: "om-oss" })} active={panel?.kind === "om-oss"} icon={FileCog}>
            Siden
          </ToolButton>
        )}
        {current === "butikk" && (
          <ToolButton onClick={() => setPanel(panel?.kind === "butikk" ? null : { kind: "butikk" })} active={panel?.kind === "butikk"} icon={ShoppingBag}>
            Butikken
          </ToolButton>
        )}
        <div role="group" aria-label="Hva musepekeren gjør" className="flex rounded-full bg-secondary p-0.5">
          {[
            { edit: true, label: "Rediger", icon: Pencil },
            { edit: false, label: "Test", icon: MousePointerClick },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => toggleMode(m.edit)}
              aria-pressed={editing === m.edit}
              title={m.edit ? "Trykk på tekster og seksjoner for å endre dem" : "Bruk nettsiden som en besøkende"}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium @min-[880px]/verktoy:px-3", editing === m.edit ? "bg-[#2563EB] text-white shadow-sm" : "text-foreground/60 hover:text-foreground")}
            >
              <m.icon className="h-3.5 w-3.5" aria-hidden /> <span className="sr-only @min-[880px]/verktoy:not-sr-only">{m.label}</span>
            </button>
          ))}
        </div>
        <ToolButton onClick={() => setPanel(panel?.kind === "stil" ? null : { kind: "stil" })} active={panel?.kind === "stil"} icon={Palette}>
          Stil
        </ToolButton>

        <div className="ml-auto flex items-center gap-2">
          {/* On narrower screens only the icon shows, with the text as a tooltip; errors always show in full */}
          <p role="status" aria-live="polite" title={statusText} className="flex max-w-[16rem] items-center gap-1.5 text-xs">
            {saving || publishing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-foreground/50" aria-hidden />
                <span className="sr-only text-foreground/65 @min-[1300px]/verktoy:not-sr-only">{statusText}</span>
              </>
            ) : message?.error || draft === "feil" ? (
              <span className="text-destructive">{statusText}</span>
            ) : message?.ok ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden />
                <span className="sr-only text-ok @min-[1300px]/verktoy:not-sr-only">{statusText}</span>
              </>
            ) : (
              <>
                <span className={cn("h-2 w-2 shrink-0 rounded-full", dirty || unpublished ? "bg-warn" : "bg-ok")} aria-hidden />
                <span className="sr-only text-foreground/70 @min-[1300px]/verktoy:not-sr-only">{statusText}</span>
              </>
            )}
          </p>
          <DraftMenu
            drafts={drafts}
            live={live}
            base={base}
            baseName={baseName}
            onOpen={(id) => void open(id)}
            onSaveAs={() => setNaming({ name: newDraftName() })}
            onRename={(d) => setNaming({ id: d.id, name: d.name })}
            onDelete={async (d) => {
              if (!window.confirm(`Slette utkastet «${d.name}»? Det kan ikke angres.`)) return;
              await deleteDraftAction(d.id);
              if (d.id === base) {
                setBase(null);
                setBaseName("");
                setDirty(true);
              }
              router.refresh();
            }}
          />
          {dirty && !publishing && (
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`Forkaste endringene som ikke er lagret? Byggeren går tilbake til ${base ? `«${baseName}»` : live ? "den publiserte nettsiden" : "det som var lagret"}.`)) return;
                await settle();
                await discardDraftAction();
                leaving.current = true;
                window.location.reload();
              }}
              title="Forkast endringene"
              aria-label="Forkast endringene"
              className="grid h-9 w-9 place-items-center rounded-full text-foreground/60 hover:bg-secondary hover:text-foreground"
            >
              <Undo2 className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={saveNow}
            disabled={publishing || saving}
            title={base ? `Lagre i «${baseName}»` : "Lagre som et nytt utkast med et navn"}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-60",
              dirty ? "border-[#F5C98E] bg-[#FDEBD3] text-[#7A4206] hover:bg-[#FBDDB5]" : "border-[#BFDCC8] bg-[#E3F1E7] text-[#1F5A3A] hover:bg-[#D3E9DA]"
            )}
          >
            {dirty ? <span className="h-2 w-2 rounded-full bg-[#E07B0B]" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
            Lagre
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={publishing || (live && !unpublished && !dirty)}
            title={live ? "Gjør endringene synlige på nettsiden" : businessLive ? "Publiser nettsiden, så alle kan se den" : "Å publisere krever at dere går live først"}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1E1B17] px-4 text-sm font-medium text-white hover:bg-black disabled:opacity-40 dark:bg-white dark:text-[#1E1B17] dark:hover:bg-white/90"
          >
            <CloudUpload className="h-4 w-4" aria-hidden /> Publiser
          </button>
        </div>
      </div>
      {/* What is being worked on, and that visitors do not see it yet (Ryan 2026-11-27) */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn">
        <span className="min-w-0 flex-1">
          {base ? (
            <>
              Du jobber i utkastet <strong>«{baseName || "Utkast"}»</strong>. Nettsiden endres ikke før du trykker «Publiser».
            </>
          ) : dirty || unpublished ? (
            <>Endringene er ikke publisert. Trykk «Lagre» for å ta vare på dem i et utkast.</>
          ) : live ? (
            <>Du ser den publiserte nettsiden. Det du endrer, vises ikke for besøkende før du publiserer.</>
          ) : (
            // Never published (simulering 2026-11-29): there is no published website to see yet
            <>Nettsiden er ikke publisert ennå. Til da ser besøkende «Kommer snart».{!businessLive && " For å publisere går dere live først."}</>
          )}
        </span>
        <a href={PREVIEW_TAB} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium underline underline-offset-2">
          Se utkastet i egen fane <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      </div>

      {/* The website, and a panel over it when something needs more than a text */}
      <div className="relative min-h-0 flex-1">
        <SitePreview host={host} published={live} className="h-full" />
        {panel && (
          <aside
            aria-label={panel.kind === "tekster" ? (texts.find((t) => t.id === panel.id)?.label ?? PANEL_TITLES.tekster) : PANEL_TITLES[panel.kind]}
            className="absolute bottom-3 right-3 top-[3.75rem] z-10 flex w-[19rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_18px_50px_-12px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="font-serif text-lg">{block ? (block.title || BLOCKS_LABEL(block)) : panel.kind === "tekster" ? (texts.find((t) => t.id === panel.id)?.label ?? PANEL_TITLES.tekster) : PANEL_TITLES[panel.kind]}</h2>
              <button type="button" onClick={() => setPanel(null)} aria-label="Lukk" className="grid h-8 w-8 place-items-center rounded-full text-foreground/60 hover:bg-secondary hover:text-foreground">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {panel.kind === "seksjon" && block && (
                <BlockFields
                  b={block}
                  set={(patch) => setBlock(block.id, patch)}
                  remove={() => {
                    if (!window.confirm("Slette denne seksjonen?")) return;
                    setBlocks((list) => list.filter((x) => x.id !== block.id));
                    setPanel(null);
                  }}
                  available={available}
                  links={options}
                  unsplash={unsplash}
                  themeColor={theme}
                  rolig={site.design.layout === "rolig"}
                  inlineTexts
                  onAddElement={() => setAddingTo({ id: block.id })}
                />
              )}

              {panel.kind === "stil" && (
                <>
                  {/* The whole layout (a customer's own, a choice for everyone 2026-12-12) */}
                  <Segmented
                    label="Oppsett"
                    value={site.design.layout ?? "standard"}
                    options={[
                      { value: "standard", label: "Standard" },
                      { value: "luftig", label: "Luftig" },
                      { value: "rolig", label: "Rolig" },
                    ]}
                    onChange={(v) => setDesign({ layout: v === "luftig" || v === "rolig" ? v : undefined })}
                  />
                  <p className="-mt-2 text-xs text-foreground/60">Luftig: bred side, store overskrifter, meny over hele skjermen på mobil, og egen header og footer. Rolig: mer luft mellom seksjonene, smalere tekst og små knapper.</p>
                  {airy && (
                    <Field label="Farge på menyen på mobil">
                      <span className="flex items-center gap-2">
                        <input type="color" value={menuColour} onChange={(e) => setTones({ menu: e.target.value as `#${string}`, menuText: undefined, menuLink: undefined })} aria-label="Velg farge på menyen på mobil" className="h-9 w-11 cursor-pointer rounded-lg border bg-background p-1" />
                        {site.design.tones?.menu && (
                          <button type="button" onClick={() => setTones({ menu: undefined, menuText: undefined, menuLink: undefined })} className="text-xs font-medium text-primary hover:underline">
                            Bruk fargen på siden
                          </button>
                        )}
                      </span>
                    </Field>
                  )}
                  <Field label="Farge">
                    <input
                      type="color"
                      value={theme}
                      onChange={(e) => {
                        sendDraft({ themeColor: e.target.value });
                        change((s) => ({ ...s, themeColor: e.target.value }));
                      }}
                      className="h-10 w-full cursor-pointer rounded-xl border bg-background px-1"
                    />
                  </Field>
                  {/* The logo is the business's own, under Bedriften min (Ryan 2026-11-29) */}
                  <OwnDetails href="/admin/bedriften#logo" title="Logo og ikon">
                    {site.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={site.logo} alt="Logoen" className="max-h-10 max-w-[10rem] object-contain" />
                    ) : (
                      "Ingen logo ennå. Navnet vises i stedet."
                    )}
                  </OwnDetails>
                  <SurfacePicker label="Bakgrunn på siden" value={site.design.page} onChange={(v) => setDesign({ page: v as BuilderSite["design"]["page"] })} themeColor={theme} />
                  {/* None chosen in «Rolig»: its own shapes (rolig.css) */}
                  <Segmented
                    label="Knapper"
                    value={site.design.buttons ?? (site.design.layout === "rolig" ? undefined : "rund")}
                    options={[
                      { value: "rund", label: "Rund" },
                      { value: "myk", label: "Myk" },
                      { value: "firkantet", label: "Firkantet" },
                    ]}
                    onChange={(v) => {
                      sendDraft({ knapper: v });
                      setDesign({ buttons: v });
                    }}
                  />
                  <Segmented
                    label="Kort"
                    value={site.design.cards ?? (site.design.layout === "rolig" ? undefined : "rund")}
                    options={[
                      { value: "rund", label: "Rund" },
                      { value: "myk", label: "Myk" },
                      { value: "firkantet", label: "Firkantet" },
                    ]}
                    onChange={(v) => {
                      sendDraft({ kort: v });
                      setDesign({ cards: v });
                    }}
                  />
                  <Segmented
                    label="Overskrifter"
                    value={site.design.font ?? "klassisk"}
                    options={[
                      { value: "klassisk", label: "Klassisk" },
                      { value: "moderne", label: "Moderne" },
                      { value: "bodoni", label: "Bodoni" },
                    ]}
                    onChange={(v) => {
                      sendDraft({ skrift: v });
                      setDesign({ font: v === "klassisk" ? undefined : v });
                    }}
                  />
                  {/* Ryan 2026-11-26 (a customer's, for everyone): the running text, and the small texts' colour */}
                  <Segmented
                    label="Brødtekst"
                    value={site.design.text ?? "standard"}
                    options={[
                      { value: "standard", label: "Standard" },
                      { value: "figtree", label: "Figtree" },
                    ]}
                    onChange={(v) => setDesign({ text: v === "figtree" ? "figtree" : undefined })}
                  />
                  <Field label="Farge på små tekster over overskrifter">
                    <span className="flex items-center gap-2">
                      <input type="color" value={site.design.accent ?? "#6b6359"} onChange={(e) => setDesign({ accent: e.target.value as `#${string}` })} aria-label="Velg farge" className="h-9 w-11 cursor-pointer rounded-lg border bg-background p-1" />
                      {site.design.accent ? (
                        <button type="button" onClick={() => setDesign({ accent: undefined })} className="text-xs font-medium text-primary hover:underline">
                          Bruk grå
                        </button>
                      ) : (
                        <span className="text-xs text-foreground/60">Grå</span>
                      )}
                    </span>
                  </Field>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={site.design.logo === "bred"} onChange={(e) => setDesign({ logo: e.target.checked ? "bred" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                    Logoen er et bredt ordmerke (lav i headeren)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={site.design.buttonText === "store"} onChange={(e) => setDesign({ buttonText: e.target.checked ? "store" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                    Store bokstaver på knappene
                  </label>
                </>
              )}

              {panel.kind === "header" && (
                <>
                  <SurfacePicker label="Bakgrunn" value={site.design.header} onChange={(v) => setDesign({ header: v as BuilderSite["design"]["header"] })} noneLabel="Over heroen" themeColor={theme} />
                  <div>
                    <span className="mb-1.5 block text-sm font-medium">Lenkene i menyen</span>
                    <LinkList name="nav" initial={site.nav?.items ?? []} value={site.nav?.items ?? []} onChange={(items) => setNav({ items })} options={options} max={8} wideChoice addLabel="Legg til lenke" empty="Ingen lenker i menyen." />
                  </div>
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={Boolean(site.nav?.cta?.show)}
                        onChange={(e) => setNav({ cta: { ...(site.nav?.cta ?? options.find((l) => l.href === "/bestill") ?? options[0]), show: e.target.checked } })}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      Knapp øverst til høyre
                    </label>
                    {site.nav?.cta?.show && (
                      <div className="space-y-1.5 rounded-xl border bg-background p-2">
                        <input value={site.nav.cta.label} onChange={(e) => setNav({ cta: { ...site.nav!.cta!, label: e.target.value } })} maxLength={40} aria-label="Teksten på knappen" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                        <select value={site.nav.cta.href} onChange={(e) => setNav({ cta: { ...site.nav!.cta!, href: e.target.value } })} aria-label="Siden knappen går til" className={cn(inputClass, "h-8 px-2 text-sm")}>
                          {options.map((o) => (
                            <option key={o.href} value={o.href}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  {(features.account || features.cart) && (
                    <fieldset className="space-y-1.5">
                      <legend className="mb-1 text-sm font-medium">Knapper til høyre</legend>
                      {features.account && (
                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                          <input type="checkbox" checked={site.nav?.account !== false} onChange={(e) => setNav({ account: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                          <span>
                            Logg inn og Min side
                            <span className="block text-xs text-foreground/55">Kundene ser ordrer, timer og medlemskap.</span>
                          </span>
                        </label>
                      )}
                      {features.cart && (
                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                          <input type="checkbox" checked={site.nav?.cart !== false} onChange={(e) => setNav({ cart: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                          Handlekurv
                        </label>
                      )}
                      {/* The social media from the footer, as icons (Ryan 2026-11-26) */}
                      <label className="flex cursor-pointer items-start gap-2 text-sm">
                        <input type="checkbox" checked={Boolean(site.nav?.social)} onChange={(e) => setNav({ social: e.target.checked ? true : undefined })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                        <span>
                          Sosiale medier
                          <span className="block text-xs text-foreground/55">Lenkene fra footeren, som små ikoner.</span>
                        </span>
                      </label>
                    </fieldset>
                  )}
                </>
              )}

              {panel.kind === "header" && airy && (
                <>
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <input type="checkbox" checked={Boolean(site.nav?.search)} onChange={(e) => setNav({ search: e.target.checked ? { label: "Søk i nettbutikken", href: options.find((o) => o.href === "/produkter")?.href ?? options[0]?.href ?? "/" } : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                      Forstørrelsesglass i headeren
                    </label>
                    {site.nav?.search && (
                      <div className="space-y-1.5 rounded-xl border bg-background p-2">
                        <input value={site.nav.search.label} onChange={(e) => setNav({ search: { ...site.nav!.search!, label: e.target.value } })} maxLength={40} aria-label="Hva forstørrelsesglasset gjør" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                        <LinkPicker value={site.nav.search.href} onChange={(href) => setNav({ search: { ...site.nav!.search!, href } })} options={options} label="Hvor den går" />
                      </div>
                    )}
                  </div>
                  <Field label="Kort linje nederst i menyen på mobil" hint="Valgfritt, for eksempel hvor dere holder til.">
                    <input value={site.nav?.note ?? ""} onChange={(e) => setNav({ note: e.target.value || undefined })} maxLength={80} className={field} />
                  </Field>
                </>
              )}

              {panel.kind === "hero" && (
                <>
                  <p className="text-xs text-foreground/65">Overskriften og teksten skriver dere rett i heroen, øverst på forsiden.</p>
                  <div className="space-y-1.5">
                    <span className="block text-sm font-medium">Bakgrunnsbilde</span>
                    <p className="text-xs text-foreground/65">Bildet som ligger bak overskriften og knappene. Uten bilde brukes bakgrunnsfargen under.</p>
                    <ImageManager images={site.content.hero?.image ? [site.content.hero.image] : []} onChange={(images) => setHero({ image: images[0], imageCredit: undefined })} namePrefix="nettside/forside" max={1} />
                    {unsplash && <UnsplashPicker onPick={(url, credit) => setHero({ image: url, imageCredit: credit })} />}
                    {site.content.hero?.imageCredit && site.content.hero.image && <p className="text-xs text-foreground/60">Foto: {site.content.hero.imageCredit.name} / Unsplash</p>}
                  </div>
                  {/* Ryan 2026-11-26 (a customer's hero, for everyone): its own picture on phones, and a silent video */}
                  {site.content.hero?.image && (
                    <>
                      <Field label="Hva bildet viser" hint="Valgfritt. For skjermlesere og Google.">
                        <input value={site.content.hero.imageAlt ?? ""} onChange={(e) => setHero({ imageAlt: e.target.value || undefined })} maxLength={200} className={cn(inputClass, "h-9 text-sm")} />
                      </Field>
                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium">Eget bilde på mobil</span>
                        <p className="text-xs text-foreground/65">Valgfritt. Et stående bilde passer best. Uten blir bildet over brukt.</p>
                        <ImageManager images={site.content.hero.mobileImage ? [site.content.hero.mobileImage] : []} onChange={(images) => setHero({ mobileImage: images[0] })} namePrefix="nettside/forside-mobil" max={1} />
                      </div>
                      {/* Ryan 2026-11-27 (a customer's, for everyone): on phones the texts above the picture */}
                      <label className="flex cursor-pointer items-start gap-2 text-sm font-medium">
                        <input type="checkbox" checked={Boolean(site.content.hero.mobileStack)} onChange={(e) => setHero({ mobileStack: e.target.checked ? ((site.content.hero?.edgeColor ?? theme) as `#${string}`) : undefined })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                        <span>
                          På mobil: teksten over bildet
                          <span className="block text-xs font-normal text-foreground/55">Teksten og knappene står midt på en farge øverst, og bildet under. Passer når teksten ellers dekker det viktigste i bildet.</span>
                        </span>
                      </label>
                      {site.content.hero.mobileStack && (
                        <Field label="Farge bak teksten på mobil">
                          <span className="flex items-center gap-2">
                            <input type="color" value={site.content.hero.mobileStack} onChange={(e) => setHero({ mobileStack: e.target.value as `#${string}` })} aria-label="Velg farge bak teksten på mobil" className="h-9 w-11 cursor-pointer rounded-lg border bg-background p-1" />
                            <span className="text-xs text-foreground/60">Gjerne fargen øverst i bildet.</span>
                          </span>
                        </Field>
                      )}
                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium">Stempel i hjørnet</span>
                        <p className="text-xs text-foreground/65">Valgfritt. Et lite, rundt merke øverst til høyre, på store skjermer. Gjerne en SVG eller PNG uten bakgrunn.</p>
                        <ImageManager images={site.content.hero.stamp ? [site.content.hero.stamp] : []} onChange={(images) => setHero({ stamp: images[0] })} namePrefix="nettside/forside-stempel" max={1} />
                      </div>
                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium">Video i bakgrunnen</span>
                        <p className="text-xs text-foreground/65">Valgfritt. Spilles uten lyd, om og om igjen, over bildet. Bildet vises mens videoen lastes, og for dem som har slått av animasjoner.</p>
                        <VideoField url={site.content.hero.video ?? ""} onChange={(video) => setHero({ video: video || undefined })} fileOnly />
                      </div>
                    </>
                  )}
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={site.content.hero?.align === "midten"} onChange={(e) => setHero({ align: e.target.checked ? "midten" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                    Tekst og knapper midt på
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={site.content.hero?.edge === "bolge"} onChange={(e) => setHero({ edge: e.target.checked ? "bolge" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                    Bølgekant nederst
                  </label>
                  {site.content.hero?.image && (
                    <label className="flex cursor-pointer items-start gap-2 text-sm font-medium">
                      <input type="checkbox" checked={site.content.hero.shade !== false} onChange={(e) => setHero({ shade: e.target.checked ? undefined : false })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                      <span>
                        Mørk toning over bildet
                        <span className="block text-xs font-normal text-foreground/55">Slå av for et lyst bilde med mørk tekst. Velg da farge på tekstene i verktøylinjen.</span>
                      </span>
                    </label>
                  )}
                  {site.content.hero?.edge === "bolge" && (
                    <Field label="Farge på bølgekanten" >
                      <span className="flex items-center gap-2">
                        <input type="color" value={site.content.hero.edgeColor ?? theme} onChange={(e) => setHero({ edgeColor: e.target.value as `#${string}` })} aria-label="Velg farge på bølgekanten" className="h-9 w-11 cursor-pointer rounded-lg border bg-background p-1" />
                        <span className="text-xs text-foreground/60">Gjerne fargen nederst i bildet.</span>
                      </span>
                    </Field>
                  )}
                  <SurfacePicker label="Bakgrunn uten bilde" value={site.content.hero?.bg} onChange={(v) => setHero({ bg: v as NonNullable<BuilderSite["content"]["hero"]>["bg"] })} noneLabel="Fargen" themeColor={theme} />
                  <Segmented
                    label="Høyde"
                    value={site.content.hero?.height ?? "stor"}
                    options={[
                      { value: "liten", label: "Lav" },
                      { value: "middels", label: "Middels" },
                      { value: "stor", label: "Høy" },
                      { value: "hel", label: "Hele" },
                    ]}
                    onChange={(height) => setHero({ height })}
                  />
                  {/* The title, the text and the buttons are elements too (heroAsElements, Ryan 2026-11-24) */}
                  <div id="toppknapper" className="scroll-mt-4" />
                  <ElementFields b={{ elements: site.content.hero?.elements, columns: site.content.hero?.columns }} set={(patch) => setHero(patch)} links={options} unsplash={unsplash} inlineTexts themeColor={theme} />
                  <button type="button" onClick={() => setAddingTo({ id: "hero" })} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    <Plus className="h-4 w-4" aria-hidden /> Legg til tekst, bilde, kort, video eller knapp
                  </button>
                </>
              )}

              {panel.kind === "footer" && (
                <>
                  <SurfacePicker label="Bakgrunn" value={site.design.footer} onChange={(v) => { setDesign({ footer: v as BuilderSite["design"]["footer"] }); setTones({ footerText: undefined, footerSoft: undefined, footerMuted: undefined, footerLine: undefined, footerHover: undefined, credit: undefined, creditText: undefined }); }} noneLabel="Standard (mørk)" themeColor={theme} />
                  {/* Its own logo in the footer, such as an emblem (Ryan 2026-11-26) */}
                  <div className="space-y-1.5">
                    <span className="block text-sm font-medium">Egen logo i footeren</span>
                    <p className="text-xs text-foreground/65">Valgfritt. Vises som den er, uten å gjøres lys. Uten den brukes logoen øverst.</p>
                    <ImageManager images={site.design.footerLogo ? [site.design.footerLogo] : []} onChange={(images) => setDesign({ footerLogo: images[0] })} namePrefix="nettside/footer" max={1} />
                  </div>
                  {airy && (
                    <Field label="Tekst under logoen" hint="En linje per linje. Tom = adressen.">
                      <textarea value={site.design.footerText ?? ""} onChange={(e) => setDesign({ footerText: e.target.value || undefined })} rows={3} maxLength={200} className={cn(inputClass, "h-auto py-2 text-sm")} />
                    </Field>
                  )}
                  <Field label="Kort beskrivelse" hint="Under navnet nederst, og i søkeresultater.">
                    <input value={site.tagline} onChange={(e) => change((s) => ({ ...s, tagline: e.target.value }))} maxLength={160} placeholder="Frisør i Oslo" className={field} />
                  </Field>
                  {/* «Snarveier» (Ryan 2026-11-24): the default ones for what is switched on, or the owner's */}
                  <div>
                    <span className="mb-1.5 block text-sm font-medium">Snarveier</span>
                    <input value={site.design.footerLinksTitle ?? ""} onChange={(e) => setDesign({ footerLinksTitle: e.target.value || undefined })} maxLength={40} placeholder="Overskrift: Snarveier" aria-label="Overskriften over snarveiene" className={cn(inputClass, "mb-2 h-8 px-2.5 text-sm")} />
                    {site.design.footerLinks ? (
                      <LinkList name="footerLinks" initial={site.design.footerLinks} value={site.design.footerLinks} onChange={(footerLinks) => setDesign({ footerLinks })} options={options} max={10} addLabel="Legg til snarvei" empty="Ingen snarveier: kolonnen vises ikke." />
                    ) : (
                      <div className="space-y-2 text-xs text-foreground/65">
                        <p>Nå vises snarveiene til funksjonene dere har slått på.</p>
                        <button
                          type="button"
                          onClick={() => setDesign({ footerLinks: DEFAULT_FOOTER_LINKS.filter((d) => options.some((o) => o.href === d.href)) })}
                          className="font-medium text-primary hover:underline"
                        >
                          Velg snarveiene selv
                        </button>
                      </div>
                    )}
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="mb-1.5 text-sm font-medium">Vis i footeren</legend>
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" checked={site.design.footerMember !== false} onChange={(e) => setDesign({ footerMember: e.target.checked ? undefined : false })} className="mt-0.5 h-4 w-4 accent-primary" />
                      <span>
                        «Bli medlem» og «Se fordeler»
                        <span className="block text-xs text-foreground/60">Bare når kundeklubben er slått på.</span>
                      </span>
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={site.design.footerPayments !== false} onChange={(e) => setDesign({ footerPayments: e.target.checked ? undefined : false })} className="h-4 w-4 accent-primary" />
                      Betalingsmåtene (Vipps, kort, Klarna …)
                    </label>
                  </fieldset>
                  <fieldset className="space-y-3">
                    <legend className="mb-1.5 text-sm font-medium">Sosiale medier</legend>
                    {SOCIAL.map((s) => (
                      <Field key={s.key} label={s.label}>
                        <input
                          type="url"
                          value={site.social?.[s.key] ?? ""}
                          onChange={(e) => change((x) => ({ ...x, social: { ...x.social, [s.key]: e.target.value } }))}
                          maxLength={300}
                          placeholder={`https://${s.hosts[0]}/…`}
                          className={field}
                        />
                      </Field>
                    ))}
                  </fieldset>
                  <button type="button" onClick={() => setPanel({ kind: "kontakt" })} className="text-sm font-medium text-primary hover:underline">
                    Kontaktinformasjon og åpningstider →
                  </button>
                </>
              )}

              {/* The contact details are the business's own, under Bedriften min (Ryan 2026-11-29): shown here, changed there */}
              {panel.kind === "kontakt" && (
                <OwnDetails href="/admin/bedriften#kontakt" title="Kontaktinformasjonen">
                  <dl className="space-y-1.5">
                    {[
                      ["Telefon", site.phone],
                      ["E-post", site.email],
                      ["Adresse", site.address],
                      ["Åpningstider", site.openingHours],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="whitespace-pre-line">{value || "Ikke fylt inn"}</dd>
                      </div>
                    ))}
                  </dl>
                </OwnDetails>
              )}

              {panel.kind === "butikk" && shopLook && <ShopLookForm initial={shopLook} compact onSaved={refreshPreview} />}

              {panel.kind === "tekster" && texts.some((t) => t.id === panel.id) && (
                <TextsForm key={panel.id} page={texts.find((t) => t.id === panel.id)!} changes={site.texts ?? {}} onChange={setText} />
              )}

              {panel.kind === "om-oss" && (
                <>
                  <p className="text-xs text-foreground/65">Overskriften og teksten skriver dere rett i siden.</p>
                  <div className="space-y-1.5">
                    <span className="block text-sm font-medium">Bilde på Om oss-siden</span>
                    <ImageManager images={site.content.about?.image ? [site.content.about.image] : []} onChange={(images) => setAbout({ image: images[0], imageCredit: undefined })} namePrefix="nettside/om-oss" max={1} />
                    {unsplash && <UnsplashPicker onPick={(url, credit) => setAbout({ image: url, imageCredit: credit })} />}
                  </div>
                  <Field label="Dette tilbyr vi" hint="Ett punkt per linje, høyst åtte.">
                    <textarea
                      value={(site.content.offers ?? []).join("\n")}
                      onChange={(e) => setContent({ offers: e.target.value.split("\n").slice(0, 8) })}
                      rows={5}
                      maxLength={2000}
                      className={area}
                    />
                  </Field>
                </>
              )}

              {panel.kind === "side" && page && (
                <>
                  <p className="text-xs text-foreground/65">Navnet og beskrivelsen kan også skrives rett i siden.</p>
                  <Field label="Navn">
                    <input value={page.title} onChange={(e) => setPage({ title: e.target.value })} maxLength={80} className={field} />
                  </Field>
                  {/* A big picture behind its name, and a small text over it (Ryan 2026-11-26) */}
                  <Field label="Liten tekst over navnet">
                    <input value={page.eyebrow ?? ""} onChange={(e) => setPage({ eyebrow: e.target.value || undefined })} maxLength={80} className={field} />
                  </Field>
                  <div className="space-y-1.5">
                    <span className="block text-sm font-medium">Stort bilde øverst</span>
                    <p className="text-xs text-foreground/65">Valgfritt. Navnet står i hvitt over bildet.</p>
                    <ImageManager images={page.image ? [page.image] : []} onChange={(images) => setPage({ image: images[0] || undefined })} namePrefix="nettside/side" max={1} />
                    {page.image && <input value={page.imageAlt ?? ""} onChange={(e) => setPage({ imageAlt: e.target.value || undefined })} maxLength={200} placeholder="Hva bildet viser" aria-label="Hva bildet viser" className={field} />}
                  </div>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input type="checkbox" checked={!page.hideHeader} onChange={(e) => setPage({ hideHeader: e.target.checked ? undefined : true })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                    <span>
                      Vis navnet og beskrivelsen øverst
                      <span className="block text-xs text-foreground/55">Slå av når den første seksjonen har sidens overskrift. Navnet brukes fortsatt i menyen og hos Google.</span>
                    </span>
                  </label>
                  <Field label="Adresse" hint={page.slug === "om-oss" ? "Om oss-siden har alltid denne adressen." : "Endres adressen, følger menyen med."}>
                    <div className="flex items-center rounded-xl border bg-background pl-3 text-sm focus-within:ring-2 focus-within:ring-primary">
                      <span className="text-foreground/50">/</span>
                      <input
                        value={page.slug}
                        onChange={(e) => {
                          const slug = slugify(e.target.value);
                          const was = page.slug;
                          change((s) => ({
                            ...s,
                            content: { ...s.content, pages: (s.content.pages ?? []).map((p) => (p.id === page.id ? { ...p, slug } : p)) },
                            nav: s.nav && { ...s.nav, items: s.nav.items.map((l) => (l.href === `/${was}` ? { ...l, href: `/${slug}` } : l)) },
                          }));
                          showAfter.current = `/${slug}`;
                        }}
                        disabled={page.slug === "om-oss"}
                        maxLength={50}
                        className="h-9 min-w-0 flex-1 bg-transparent px-1 outline-none disabled:text-foreground/60"
                      />
                    </div>
                  </Field>
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm(`Fjerne siden «${page.title}»? Den forsvinner fra nettsiden når endringene publiseres.`)) return;
                      change((s) => ({
                        ...s,
                        content: { ...s.content, pages: (s.content.pages ?? []).filter((p) => p.id !== page.id) },
                        nav: s.nav && { ...s.nav, items: s.nav.items.filter((l) => l.href !== `/${page.slug}`) },
                      }));
                      select("forside");
                    }}
                    className="text-xs text-destructive hover:underline"
                  >
                    Fjern siden
                  </button>
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      <AddElementDialog
        open={addingTo !== null}
        onOpenChange={(open) => !open && setAddingTo(null)}
        onAdd={(kinds, columns) => {
          const to = addingTo;
          setAddingTo(null);
          if (!to) return;
          const hero = to.id === "hero";
          const b = hero ? null : blocks.find((x) => x.id === to.id);
          if (!hero && !b) return;
          const list = (hero ? site.content.hero?.elements : b?.elements) ?? [];
          const made = kinds.map((kind) => newElement(kind, options));
          // Right after the element whose «+» it was, first for the section's own heading, else last
          const found = to.after ? list.findIndex((x) => x.id === to.after) : -1;
          const at = to.after === undefined ? list.length : to.after === null ? 0 : found === -1 ? list.length : found + 1;
          const elements = [...list.slice(0, at), ...made, ...list.slice(at)].slice(0, 12);
          if (hero) setHero({ elements, ...(columns ? { columns } : {}) });
          else setBlock(b!.id, { elements, ...(columns ? { columns } : {}) });
          // Texts are written on the page; pictures, cards and the rest are filled in in the settings
          const first = made.find((x) => x.kind !== "tekst");
          if (first) {
            setPanel(hero ? { kind: "hero" } : { kind: "seksjon", id: b!.id });
            window.setTimeout(() => document.getElementById(`element-${first.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
          }
        }}
      />
      <StartDialog
        open={starting && wide}
        drafts={drafts}
        onNew={async (name) => {
          setStarting(false);
          await saveTo({ name });
        }}
        onOpen={(id) => {
          setStarting(false);
          void open(id);
        }}
        onClose={() => setStarting(false)}
      />
      <PublishDialog open={confirming} name={base ? baseName || "Utkast" : null} live={live} businessLive={businessLive} onClose={() => setConfirming(false)} onPublish={() => void publish()} />
      <NameDialog
        state={naming}
        onClose={() => setNaming(null)}
        onDone={async (name) => {
          const was = naming;
          setNaming(null);
          if (was?.id) {
            const result = await renameDraftAction(was.id, name);
            if (result.error) return setMessage({ error: result.error });
            if (was.id === base) setBaseName(name.trim());
            router.refresh();
          } else await saveTo({ name });
        }}
      />
      <LinkDialog
        state={linking}
        options={options}
        onClose={() => setLinking(null)}
        onDone={(href) => {
          answerLink(href);
          setLinking(null);
        }}
      />
      <AddSectionDialog
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        blocks={blocks}
        available={available}
        onAdd={(type) => {
          const made = newBlock(type, blocks);
          const at = adding ?? blocks.length;
          setBlocks((list) => [...list.slice(0, at), made, ...list.slice(at)]);
          setAdding(null);
          setPanel({ kind: "seksjon", id: made.id });
        }}
      />
    </div>
  );
}

/** «Lenke» in the text toolbar: the marked words go to a page on the site or another address */
function LinkDialog({ state, options, onClose, onDone }: { state: { href: string } | null; options: SiteLink[]; onClose: () => void; onDone: (href: string | null) => void }) {
  const [href, setHref] = useState("");
  const [shown, setShown] = useState<typeof state>(null);
  // A new question: start from the link there is, or the first page
  if (state !== shown) {
    setShown(state);
    if (state) setHref(state.href || options[0]?.href || "/");
  }
  const ok = Boolean(safeHref(href));
  return (
    <Dialog open={state !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{state?.href ? "Endre lenken" : "Legg til lenke"}</DialogTitle>
        <DialogDescription>Ordene du markerte, blir en lenke hit.</DialogDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ok) onDone(safeHref(href));
          }}
          className="space-y-4"
        >
          <LinkPicker value={href} onChange={setHref} options={options} label="Hvor lenken går" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={!ok} className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {state?.href ? "Lagre lenken" : "Legg til lenke"}
            </button>
            {state?.href && (
              <button type="button" onClick={() => onDone(null)} className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-destructive hover:bg-destructive/10">
                Fjern lenken
              </button>
            )}
            <button type="button" onClick={onClose} className="ml-auto inline-flex h-9 items-center rounded-full px-3 text-sm text-foreground/70 hover:bg-secondary">
              Avbryt
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The menu's other settings, kept when its links change */
const rest = (nav: BuilderSite["nav"]) => ({ cta: nav?.cta, account: nav?.account, cart: nav?.cart });

const swap = <T,>(list: T[], a: number, b: number) => {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

function BLOCKS_LABEL(b: SiteBlock) {
  return BLOCKS[b.type]?.label ?? "Seksjon";
}

/** Where the toolbar is narrow (under 1040 px of its own width), only the icon shows, with the name as its tooltip */
/** Details that are the business's own (Bedriften min): what they are now, and where to change them */
function OwnDetails({ href, title, children }: { href: string; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border bg-secondary/40 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Building2 className="h-4 w-4 text-foreground/55" aria-hidden /> {title}
      </p>
      <div className="text-foreground/80">{children}</div>
      <p className="text-xs text-muted-foreground">Hentes fra Bedriften min, og brukes også i e-postene og på kvitteringene.</p>
      <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
        Endre under Bedriften min →
      </Link>
    </div>
  );
}

function ToolButton({ onClick, active, icon: Icon, children }: { onClick: () => void; active: boolean; icon: typeof Palette; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={children}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-sm font-medium transition-colors @min-[1040px]/verktoy:px-3",
        active ? "border-primary bg-accent text-accent-foreground" : "bg-card hover:bg-secondary"
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      <span className="sr-only @min-[1040px]/verktoy:not-sr-only">{children}</span>
    </button>
  );
}

/** «Utkast 24. nov.»: a name to start from */
const newDraftName = () => `Utkast ${new Date().toLocaleDateString("nb-NO", { day: "numeric", month: "short" })}`;

const when = (iso: string) =>
  new Date(iso).toLocaleString("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * The drafts (Ryan 2026-11-24): which one is open, and the team's others to open, rename or delete, and
 * the published website to start from. The list is the same for everyone in the business.
 */
function DraftMenu({
  drafts,
  live,
  base,
  baseName,
  onOpen,
  onSaveAs,
  onRename,
  onDelete,
}: {
  drafts: DraftInfo[];
  /** The website has been published; before that, the main version is not «Publisert» */
  live: boolean;
  base: string | null;
  baseName: string;
  onOpen: (id: string | null) => void;
  onSaveAs: () => void;
  onRename: (d: DraftInfo) => void;
  onDelete: (d: DraftInfo) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const item = "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-secondary";
  const main = live ? "Publisert versjon" : "Nettsiden";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`Utkastene: ${base ? baseName || "Utkast" : main} er åpen`}
        className="inline-flex h-9 max-w-[14rem] shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium hover:bg-secondary"
      >
        <Files className="h-4 w-4 shrink-0" aria-hidden />
        {/* The name only where there is room; the tooltip says it otherwise */}
        <span className="sr-only truncate @min-[800px]/verktoy:not-sr-only">{base ? baseName || "Utkast" : main}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-foreground/60" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-80 rounded-2xl border bg-card p-1.5 shadow-lg">
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-foreground/60">Åpne</p>
          <button type="button" role="menuitem" onClick={() => (setOpen(false), onOpen(null))} className={item}>
            <span className="flex-1">
              <span className="block font-medium">{main}</span>
              <span className="block text-xs text-foreground/60">{live ? "Nettsiden slik den er nå" : "Ikke publisert ennå"}</span>
            </span>
            {!base && <Check className="h-4 w-4 text-ok" aria-hidden />}
          </button>
          {drafts.map((d) => (
            <div key={d.id} className="group flex items-center gap-1 rounded-lg hover:bg-secondary">
              <button type="button" role="menuitem" onClick={() => (setOpen(false), onOpen(d.id))} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{d.name}</span>
                  <span className="block truncate text-xs text-foreground/60">
                    Lagret {when(d.updatedAt)}
                    {d.updatedBy ? ` av ${d.updatedBy}` : ""}
                  </span>
                </span>
                {d.id === base && <Check className="h-4 w-4 shrink-0 text-ok" aria-hidden />}
              </button>
              <button type="button" onClick={() => (setOpen(false), onRename(d))} aria-label={`Gi «${d.name}» nytt navn`} title="Gi nytt navn" className="grid h-8 w-8 place-items-center rounded-full text-foreground/60 hover:bg-card hover:text-foreground">
                <Pencil className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" onClick={() => (setOpen(false), onDelete(d))} aria-label={`Slett «${d.name}»`} title="Slett" className="mr-1 grid h-8 w-8 place-items-center rounded-full text-foreground/60 hover:bg-card hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
          {drafts.length === 0 && <p className="px-2.5 py-2 text-xs text-foreground/60">Ingen lagrede utkast ennå. Trykk «Lagre» for å lage det første.</p>}
          <div className="mt-1 border-t pt-1">
            <button type="button" role="menuitem" onClick={() => (setOpen(false), onSaveAs())} className={item}>
              <FilePlus2 className="h-4 w-4" aria-hidden /> Lagre som nytt utkast …
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The name of a new draft, or a new name for one */
function NameDialog({ state, onClose, onDone }: { state: { id?: string; name: string } | null; onClose: () => void; onDone: (name: string) => void }) {
  return (
    <Dialog open={state !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{state?.id ? "Gi utkastet nytt navn" : "Lagre som utkast"}</DialogTitle>
        <DialogDescription>{state?.id ? "Navnet alle i teamet ser." : "Gi utkastet et navn, så resten av teamet kan finne det og se på det."}</DialogDescription>
        {state && <NameForm key={state.id ?? state.name} initial={state.name} rename={Boolean(state.id)} onClose={onClose} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ initial, rename, onClose, onDone }: { initial: string; rename: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState(initial);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onDone(name);
      }}
      className="space-y-3"
    >
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus aria-label="Navn på utkastet" className={cn(inputClass, "h-10 text-sm")} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="h-9 rounded-full px-4 text-sm font-medium hover:bg-secondary">
          Avbryt
        </button>
        <button type="submit" disabled={!name.trim()} className="h-9 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          {rename ? "Lagre navnet" : "Lagre"}
        </button>
      </div>
    </form>
  );
}

/** The website as it will be, with what is being worked on, in a tab of its own (preview.ts) */
const PREVIEW_TAB = "/api/forhandsvisning?sti=%2F";

/**
 * When the builder opens on the published website (Ryan 2026-11-27): start a new draft, or go on with one
 * the team has. Editing then happens in a draft, which visitors do not see before it is published.
 */
function StartDialog({ open, drafts, onNew, onOpen, onClose }: { open: boolean; drafts: DraftInfo[]; onNew: (name: string) => void; onOpen: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(newDraftName);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Rediger i et utkast</DialogTitle>
        <DialogDescription>
          Du jobber i et utkast, og nettsiden endres ikke før du trykker «Publiser». Underveis kan du se utkastet i en egen fane, slik det blir når det er ute.
        </DialogDescription>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onNew(name);
          }}
          className="space-y-2"
        >
          <label className="block text-sm font-medium" htmlFor="nytt-utkast">
            Nytt utkast
          </label>
          <div className="flex gap-2">
            <input id="nytt-utkast" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus className={cn(inputClass, "h-10 flex-1 text-sm")} />
            <button type="submit" disabled={!name.trim()} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              <FilePlus2 className="h-4 w-4" aria-hidden /> Start
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Starter fra nettsiden slik den er publisert nå.</p>
        </form>
        {drafts.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Eller fortsett på et utkast</p>
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {drafts.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => onOpen(d.id)} className="w-full rounded-lg border px-3 py-2 text-left text-sm hover:bg-secondary">
                    <span className="block font-medium">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      Lagret {when(d.updatedAt)}
                      {d.updatedBy ? ` av ${d.updatedBy}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button type="button" onClick={onClose} className="justify-self-start text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
          Bare se på nettsiden
        </button>
      </DialogContent>
    </Dialog>
  );
}

/**
 * «Publiser» asks first, and offers to look at it in a tab of its own (Ryan 2026-11-27). The first time,
 * before the business has gone live, it says so before the click: what is made is saved, and the next
 * page is «Gå live» (publishBuilder, simulering 2026-11-29).
 */
function PublishDialog({ open, name, live, businessLive, onClose, onPublish }: { open: boolean; name: string | null; live: boolean; businessLive: boolean; onClose: () => void; onPublish: () => void }) {
  const toGoLive = !live && !businessLive;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{name ? `Publisere «${name}»?` : live ? "Publisere endringene?" : "Publisere nettsiden?"}</DialogTitle>
        <DialogDescription>
          {live
            ? "Nettsiden blir slik du ser den i redigereren, og alle som besøker den, ser det med en gang."
            : toGoLive
              ? "For å publisere går dere live først. Det du har laget, lagres nå, og på neste side legger dere inn kort og ser hva det koster."
              : "Nettsiden blir publisert slik du ser den i redigereren. Da kan alle se den, og søkemotorene kan finne den."}{" "}
          Se gjerne over hele siden i en egen fane først.
        </DialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <a href={PREVIEW_TAB} target="_blank" rel="noopener" className="mr-auto inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium hover:bg-secondary">
            <ExternalLink className="h-4 w-4" aria-hidden /> Se i egen fane
          </a>
          <button type="button" onClick={onClose} className="h-9 rounded-full px-4 text-sm font-medium hover:bg-secondary">
            Avbryt
          </button>
          <button type="button" onClick={onPublish} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1E1B17] px-4 text-sm font-medium text-white hover:bg-black">
            <CloudUpload className="h-4 w-4" aria-hidden /> {toGoLive ? "Lagre og gå live" : "Publiser"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
