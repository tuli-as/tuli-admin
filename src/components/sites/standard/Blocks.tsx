import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Check, ChevronDown, Gift, Instagram, Mail, MapPin, Phone, Play, Quote, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProductCard from "@/components/product/ProductCard";
import { listPublishedArticles } from "@/plugins/blog/api/articles";
import { homeCampaignCards } from "@/plugins/campaigns/api/campaigns";
import { getBrands, getFeaturedProducts, getProducts } from "@/plugins/shop/api/catalog";
import { getInstagramPosts } from "@/lib/instagram";
import CampaignCarousel from "@/components/campaigns/CampaignCarousel";
import { CampaignCard } from "@/components/campaigns/HomeCampaigns";
import { toCardProduct } from "@/plugins/shop/shared/product-card";
import { getTreatmentGroups } from "@/lib/treatments";
import { hasFromPrice, lowestPrice } from "@/lib/treatment-types";
import { isPathEnabled } from "@/lib/tenant/modules";
import { BLOCKS, blockAvailable, liveLinks, surfaceLook } from "@/lib/tenant/site-design";
import { footerLook, isRolig } from "@/lib/tenant/rolig";
import type { constantsOf } from "@/lib/tenant/site-constants";
import { buttonLookProps, buttonSize } from "@/lib/tenant/looks";
import { lookAttrs, lookStyle, plainText, safeHref, videoSource } from "@/lib/tenant/rich-text";
import type { ButtonLook, SiteBlock, SiteElement, TenantModules, TenantSettings, TextLook } from "@/lib/tenant/types";
import { cn, externalLinkProps, formatPrice } from "@/lib/utils";
import { Rich } from "./Rich";
import { Contact } from "./StandardHome";
import Wave from "./Wave";
import ProductShowcase from "./ProductShowcase";
import GalleryStrip from "./GalleryStrip";
import MapEmbed from "./MapEmbed";
import NewsletterForm from "./NewsletterForm";
import { wordsFor } from "@/lib/tenant/words";
import { listCourses } from "@/plugins/courses/api/data";
import { pluginBlockView } from "@/plugins/blocks";
import { readableOn } from "@/lib/tenant/brand-style";

// The sections of the standard template's home page (src/lib/tenant/site-design.ts), drawn in the
// owner's order. Content sections show what the owner wrote. Function sections show the function's own
// data, live: with nothing to show yet (no products, no treatments) visitors get nothing, and the owner's
// preview gets a note saying where to add it. Every section can be clicked in the preview (data-edit).

export interface BlockContext {
  c: ReturnType<typeof constantsOf>;
  settings: TenantSettings;
  modules: TenantModules;
  /** The owner's preview: empty function sections say what is missing */
  preview: boolean;
}

const paragraphs = (text = "") => text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
// data-innhold: texts, pictures, cards, videos and buttons can be added to it (the toolbar's «Legg til»):
// every section can (Ryan 2026-11-23)
const edit = (b: SiteBlock) => ({ "data-edit": `block:${b.id}`, "data-edit-only": "", "data-innhold": "", "data-seksjon": b.type, "data-visning": b.layout, "data-tett": b.flush ? "" : undefined, ...(b.anchor ? { id: b.anchor } : {}) });
const heading = "font-serif text-4xl font-normal tracking-tight text-balance md:text-5xl";
/** A small text in capitals over a heading (Ryan 2026-11-26) */
const EYEBROW = "over text-xs uppercase tracking-[0.3em] text-muted-foreground";
/** The level of a section's heading: h1 when the owner chose it (the first on a page), else h2 */
const titleTag = (b: SiteBlock) => (b.looks?.title?.tag === "h1" ? "h1" : "h2");

/** A section's small text over its heading, when it has one; written on the page in the editor */
function Eyebrow({ b, preview, className }: { b: SiteBlock; preview: boolean; className?: string }) {
  if (!b.eyebrow) return null;
  return <Txt path={`block:${b.id}:eyebrow`} value={b.eyebrow} placeholder="Liten tekst over overskriften" preview={preview} plain className={cn(EYEBROW, "mb-3", className)} />;
}

/** Stars out of five, for reviews */
function Stars({ rating }: { rating: number }) {
  const full = Math.round(rating);
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${rating.toLocaleString("nb-NO")} av 5 stjerner`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={i < full ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4 text-muted"} aria-hidden />
      ))}
    </span>
  );
}

/** «Sju sorter»: the number in words, for {antall} in a heading */
const COUNT_WORDS = ["Null", "Én", "To", "Tre", "Fire", "Fem", "Seks", "Sju", "Åtte", "Ni", "Ti", "Elleve", "Tolv"];

/** Soft, muted tones for the reviewers' initials */
const AVATARS = ["bg-[#EADBC8] text-[#6B5235]", "bg-[#D8E2D1] text-[#4C5F44]", "bg-[#EBD5D0] text-[#7A4A42]", "bg-[#D5DEE7] text-[#44596D]", "bg-[#E7E0C4] text-[#665B30]"];

/** A button's small picture before its words */
function ButtonIcon({ look }: { look?: ButtonLook }) {
  const Icon = look?.icon === "kalender" ? CalendarCheck : look?.icon === "pil" ? ArrowRight : look?.icon === "instagram" ? Instagram : null;
  return Icon ? <Icon className="h-4 w-4" aria-hidden /> : null;
}
// luft: the air over and under it, more of it in the layout «Rolig» (rolig.css)
const wrap = "luft container mx-auto px-4 py-14 md:py-20";

/**
 * A text the owner can write in, right on the page, in the editor (PreviewBridge makes it editable in
 * «Rediger»). `path` says where it is kept: "block:<id>:title", "block:<id>:items.0.text", "hero:title",
 * "about:text", "page:title". Empty, it shows its fallback; empty without one, visitors get nothing and
 * the editor gets a placeholder to write in. `multiline`: paragraphs, with a blank line between.
 */
export function Txt({
  as: Tag = "p",
  path,
  value,
  fallback,
  placeholder,
  preview,
  multiline = false,
  plain = false,
  hide = false,
  look,
  className,
}: {
  as?: "p" | "h1" | "h2" | "h3" | "span" | "div" | "blockquote";
  path: string;
  value?: string;
  fallback?: string;
  placeholder: string;
  preview: boolean;
  multiline?: boolean;
  /** Font, size and alignment from the text toolbar */
  look?: TextLook;
  /** Words only, no bold or links: a page's name, a button (also used where markup cannot be) */
  plain?: boolean;
  /** Hidden from visitors (a section's own heading or text, Ryan 2026-11-24); shown faded to the owner */
  hide?: boolean;
  className?: string;
}) {
  const text = value?.trim() || fallback || "";
  if ((!text || hide) && !preview) return null;
  // Keyed by the text: drawn anew when it changes, since the editor may have changed it in place
  const props = { "data-tekst": path, "data-placeholder": placeholder, ...(multiline ? { "data-multiline": "" } : {}), ...(plain ? { "data-ren": "" } : {}), ...(hide ? { "data-tekst-skjult": "" } : {}), ...lookAttrs(look) };
  const style = lookStyle(look);
  if (multiline) {
    return (
      <div key={text} {...props} style={style} className={className}>
        {paragraphs(text).map((p, i) => (
          <p key={i}>
            <Rich text={p} />
          </p>
        ))}
      </div>
    );
  }
  return (
    <Tag key={text} {...props} style={style} className={className}>
      {plain ? text : text && <Rich text={text} />}
    </Tag>
  );
}

function Head({ b, preview, title, text, center = false, withText = true }: { b: SiteBlock; preview: boolean; title?: string; text?: string; center?: boolean; withText?: boolean }) {
  if (!b.title && !title && !b.text && !text && !b.eyebrow && !preview) return null;
  // Centred when the owner put the heading in the middle (Ryan 2026-11-26)
  const centred = center || b.looks?.title?.align === "midten";
  return (
    <div className={cn("mb-8 max-w-2xl", centred && "mx-auto text-center md:mb-14")}>
      <Eyebrow b={b} preview={preview} />
      <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} fallback={title} placeholder="Skriv en overskrift" preview={preview} className={heading} />
      {withText && <Txt path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} fallback={text} placeholder="Skriv en kort tekst (valgfritt)" preview={preview} className="mt-3 leading-relaxed text-foreground/75" />}
    </div>
  );
}

const More = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="kort-lenke mt-8 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
    {children} <ArrowRight className="h-4 w-4" aria-hidden />
  </Link>
);

/** In the owner's preview only: a function section with nothing to show yet */
function Empty({ b, text }: { b: SiteBlock; text: string }) {
  const kind = BLOCKS[b.type];
  return (
    <section {...edit(b)} className={wrap}>
      <div className="kort rounded-3xl border-2 border-dashed px-6 py-10 text-center text-foreground/70">
        <p className="font-serif text-2xl text-foreground">{b.title || kind.label}</p>
        <p className="mx-auto mt-2 max-w-md text-sm">{text} Besøkende ser ikke denne seksjonen før da.</p>
      </div>
      <Elements b={b} preview />
    </section>
  );
}

/** A coloured field with a heading and one button: booking, gift cards, the club, and «Oppfordring» */
/** `dark`: the business's colour is dark, so the see-through header turns white over the field (a light colour keeps it dark) */
function Banner({ b, title, text, button, icon: Icon, preview, children, dark = true }: { b: SiteBlock; title: string; text?: string; button?: { label: string; href: string }; icon?: typeof Gift; preview: boolean; children?: React.ReactNode; dark?: boolean }) {
  return (
    <section {...edit(b)} className="container mx-auto px-4 py-10 md:py-14">
      <div data-header-dark={dark || undefined} className="kort flex flex-col items-start gap-6 rounded-3xl bg-primary px-6 py-10 text-primary-foreground md:flex-row md:items-center md:justify-between md:px-12 md:py-14">
        <div className="max-w-2xl">
          <Txt as="h2" path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} fallback={title} placeholder="Skriv en overskrift" preview={preview} className="font-serif text-3xl font-normal tracking-tight text-balance md:text-4xl" />
          <Txt path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} fallback={text} placeholder="Skriv en kort tekst" preview={preview} className="mt-3 leading-relaxed opacity-85" />
          {children}
        </div>
        {button && (
          <Button asChild size="lg" className="shrink-0 rounded-full bg-white text-black hover:bg-white/90">
            <Link href={button.href} {...externalLinkProps(button.href)}>
              {Icon && <Icon className="h-4 w-4" aria-hidden />} {button.label}
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

function Photo({ src, alt = "", credit, className, sizes }: { src: string; alt?: string; credit?: SiteBlock["imageCredit"]; className?: string; sizes: string }) {
  return (
    <div className={cn("kort relative overflow-hidden rounded-3xl bg-secondary", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
      {credit && (
        <a href={`${credit.url}?utm_source=tuli&utm_medium=referral`} target="_blank" rel="noopener noreferrer" className="absolute bottom-2 right-3 text-[11px] text-white/80 drop-shadow hover:text-white">
          Foto: {credit.name} / Unsplash
        </a>
      )}
    </div>
  );
}

/** A video from YouTube or Vimeo in their player, or a file uploaded here */
function Video({ url, preview }: { url: string; preview: boolean }) {
  const v = videoSource(url);
  if (!v)
    return preview ? (
      <div className="kort grid aspect-video w-full place-items-center rounded-3xl border-2 border-dashed px-6 text-center text-sm text-foreground/60">
        Lim inn en lenke til YouTube eller Vimeo, eller last opp en video, i innstillingene for seksjonen
      </div>
    ) : null;
  if (v.kind === "fil") return <video src={v.src} controls playsInline preload="metadata" className="kort aspect-video w-full rounded-3xl bg-black object-contain" />;
  return (
    <iframe
      src={v.src}
      title="Video"
      loading="lazy"
      allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      className="kort aspect-video w-full rounded-3xl border-0 bg-black"
    />
  );
}

/** The hero's title, as it was before it became an element */
const HERO_TITLE = "max-w-3xl font-serif text-5xl font-normal leading-[1.05] tracking-tight text-balance md:text-7xl";

/** A text the owner made a heading, by its level */
const HEADINGS = {
  h1: "font-serif text-5xl font-normal leading-[1.05] tracking-tight text-balance md:text-6xl",
  h2: heading,
  h3: "font-serif text-2xl font-normal tracking-tight md:text-3xl",
} as const;

const IMAGE_WIDTH = { liten: "max-w-sm", middels: "max-w-2xl", stor: "max-w-none" } as const;
// Four: two on phones, as a customer's four ways in (Ryan 2026-11-26)
const COLUMNS = { 2: "md:grid-cols-2", 3: "md:grid-cols-2 lg:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" } as const;

/**
 * What the owner added under a section's own content (Ryan 2026-11-22): texts, pictures, cards, videos,
 * lists and buttons, in their order. Buttons next to each other stand in one row. With `columns` they stand
 * side by side in two, three or four columns, so a section can be split in two: a text and a picture, or
 * three cards (Ryan 2026-11-23). In the editor each can be clicked (data-element) and the texts written in;
 * empty ones show what is missing, for the owner only. The hero has them too, under its buttons, with the
 * id «hero» (StandardHome.tsx).
 */
export function Elements({ b, preview, center = false, onColour = false, onBrandLight = false, hero = false, logo }: { b: Pick<SiteBlock, "id" | "elements" | "columns">; preview: boolean; center?: boolean; onColour?: boolean; /** On the business's own light colour (the hero): its buttons are dark, not in that colour */ onBrandLight?: boolean; /** The hero: its title and texts in its own sizes, first in it */ hero?: boolean; /** The business's logo, for a heading shown as the logo (TextLook.logo) */ logo?: string }) {
  const list = (b.elements ?? []).filter((e) => preview || shows(e));
  if (!list.length) return null;
  const groups: SiteElement[][] = [];
  for (const e of list) {
    const last = groups.at(-1);
    if (e.kind === "knapp" && last?.[0].kind === "knapp") last.push(e);
    else groups.push([e]);
  }
  const cols = b.columns;
  const mark = (e: SiteElement) => ({ "data-element": `${b.id}:${e.id}` });
  const path = (e: SiteElement, field?: string) => `block:${b.id}:el.${e.id}${field ? `.${field}` : ""}`;
  // In columns each thing fills its column, and a text stands left (it reads better beside a picture)
  const centred = center && !cols;
  return (
    <div
      data-elementer=""
      className={cn(
        hero ? "gap-6" : "mt-8 gap-6",
        cols ? cn("grid", COLUMNS[cols], cols === 4 && "gap-3 sm:gap-4 lg:gap-6", list.some((e) => e.kind === "kort") ? "items-stretch" : "items-center", "text-left") : "flex flex-col",
        // People side by side: not wider than they read well (a customer's team, Ryan 2026-11-26)
        cols === 2 && list.every((e) => e.kind === "kort" && e.open) && "mx-auto max-w-4xl gap-10 lg:gap-14",
        centred && "items-center text-center"
      )}
    >
      {groups.map((g, gi) => {
        const e = g[0];
        if (e.kind === "knapp")
          return (
            // In the hero, a little more room between the heading and the buttons
            <div key={e.id} data-knapperad="" className={cn("flex flex-wrap gap-3", centred && "justify-center", hero && gi > 0 && "mt-4 md:mt-6", hero && centred && "flex-col sm:flex-row max-w-sm sm:max-w-none mx-auto w-full sm:w-auto")}>
              {g.map((k) => {
                if (k.kind !== "knapp") return null;
                const href = safeHref(k.href);
                const look = k.variant === "kant" ? "outline" : "default";
                const label = <Txt as="span" path={path(k)} value={k.label} placeholder="Tekst på knappen" preview={preview} plain />;
                // Its own colour, shape and size, when chosen (Ryan 2026-11-24)
                const own = buttonLookProps(k.look, k.variant === "kant" ? "kant" : "fylt");
                return (
                  <Button
                    key={k.id}
                    asChild
                    size={buttonSize(k.look)}
                    variant={look}
                    {...own}
                    className={cn("rounded-full", hero && "sm:min-w-48", own.style ? "hover:opacity-90" : onColour ? (look === "outline" ? "border-current bg-white/5 text-current backdrop-blur-sm hover:bg-white/15" : "bg-white text-black hover:bg-white/90") : onBrandLight && (look === "outline" ? "border-current bg-transparent text-current hover:bg-black/5" : "bg-[var(--foreground)] text-[var(--background)] hover:opacity-90"), preview && !href && "border-dashed opacity-70")}
                  >
                    {href ? (
                      <Link {...mark(k)} href={href} {...externalLinkProps(href)}>
                        <ButtonIcon look={k.look} />
                        {label}
                      </Link>
                    ) : (
                      <span {...mark(k)}>
                        <ButtonIcon look={k.look} />
                        {label}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
          );
        if (e.kind === "tekst") {
          // A heading, a paragraph, or a small text over a heading, as chosen in the text toolbar (Ryan 2026-11-24, 2026-11-26)
          const tag = e.look?.tag && e.look.tag !== "p" ? e.look.tag : null;
          return (
            <div key={e.id} {...mark(e)} className="w-full">
              {tag === "over" ? (
                <Txt path={path(e)} value={e.text} look={e.look} placeholder="Liten tekst over overskriften" preview={preview} className={hero ? "text-xs uppercase tracking-[0.35em] opacity-85 md:text-sm" : cn(EYEBROW, onColour && "text-current opacity-80")} />
              ) : tag && e.look?.logo && logo && !preview ? (
                // The heading as the logo, its words for screen readers (Ryan 2026-11-26)
                (() => {
                  const H = tag;
                  return (
                    <H className={cn("w-full", centred && "mx-auto")}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- a logo of any shape (often SVG), sized by width */}
                      <img src={logo} alt={plainText(e.text)} className={cn("h-auto", hero ? "w-full max-w-[min(760px,90vw)]" : "w-full max-w-md", centred && "mx-auto")} />
                    </H>
                  );
                })()
              ) : tag ? (
                <Txt as={tag} path={path(e)} value={e.text} look={e.look} placeholder="Skriv overskriften her" preview={preview} className={cn(hero && tag === "h1" ? HERO_TITLE : HEADINGS[tag], centred && "mx-auto", hero && centred && "max-w-none")} />
              ) : (
                <Txt multiline path={path(e)} value={e.text} look={e.look} placeholder="Skriv teksten her" preview={preview} className={cn("space-y-4 leading-relaxed", hero ? "max-w-xl text-lg opacity-85" : onColour ? "opacity-90" : "text-foreground/80", centred && "mx-auto")} />
              )}
            </div>
          );
        }
        // A picture that is the page's heading (a logo or a wordmark), its description read aloud (Ryan 2026-11-26)
        if (e.kind === "bilde" && e.heading && e.src)
          return (
            <h1 key={e.id} {...mark(e)} className={cn("w-full", IMAGE_WIDTH[e.size ?? "middels"], centred && "mx-auto")}>
              {/* Its own on phones when there is one, such as the wordmark centred (Ryan 2026-11-27) */}
              <picture>
                {e.mobileSrc && <source media="(max-width: 767px)" srcSet={e.mobileSrc} />}
                {/* eslint-disable-next-line @next/next/no-img-element -- a logo of any shape (often SVG), sized by width */}
                <img src={e.src} alt={e.alt ?? ""} className="h-auto w-full drop-shadow-[0_2px_18px_rgba(122,72,0,0.16)]" />
              </picture>
            </h1>
          );
        if (e.kind === "bilde")
          return (
            <figure key={e.id} {...mark(e)} className={cn("w-full", IMAGE_WIDTH[e.size ?? "middels"], centred && "mx-auto")}>
              {e.src ? (
                <div className="kort relative overflow-hidden rounded-3xl bg-secondary">
                  <Image src={e.src} alt={e.alt ?? ""} width={1600} height={1000} sizes={cols ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 66vw, 100vw"} className="h-auto w-full" />
                  {e.credit && <Credit credit={e.credit} />}
                </div>
              ) : (
                <div className="kort grid aspect-[4/3] place-items-center rounded-3xl border-2 border-dashed text-sm text-foreground/60">Velg et bilde</div>
              )}
            </figure>
          );
        if (e.kind === "kort") return <Card key={e.id} e={e} preview={preview} mark={mark(e)} path={(f) => path(e, f)} compact={cols === 4} />;
        if (e.kind === "liste") return <List key={e.id} e={e} preview={preview} mark={mark(e)} path={(f) => path(e, f)} onColour={onColour} />;
        return (
          <div key={e.id} {...mark(e)} className="w-full max-w-3xl">
            <Video url={e.url} preview={preview} />
          </div>
        );
      })}
    </div>
  );
}

const Credit = ({ credit }: { credit: { name: string; url: string } }) => (
  <a href={`${credit.url}?utm_source=tuli&utm_medium=referral`} target="_blank" rel="noopener noreferrer" className="absolute bottom-2 right-3 text-[11px] text-white/80 drop-shadow hover:text-white">
    Foto: {credit.name} / Unsplash
  </a>
);

const CARD_SHAPES = { kvadrat: "aspect-square sm:aspect-[8/7]", staende: "aspect-square sm:aspect-[4/5]" } as const;

/**
 * A card: a picture on top, a title and a text, the whole card a link when it has one. Ryan 2026-11-26:
 * its link's own words, a line under the title (a role), more text behind «Les mer», a square or upright
 * picture, and «open» without frame (a person on a team). `compact`: four across, two on phones.
 */
function Card({ e, preview, mark, path, compact = false }: { e: Extract<SiteElement, { kind: "kort" }>; preview: boolean; mark: Record<string, string>; path: (field: string) => string; compact?: boolean }) {
  const href = e.href ? safeHref(e.href) : null;
  const open = Boolean(e.open);
  const aspect = e.shape ? CARD_SHAPES[e.shape] : "aspect-[4/3]";
  const body = (
    <>
      {e.image ? (
        <div className={cn("relative overflow-hidden bg-secondary", aspect, open && "kort mb-6 rounded-3xl")}>
          <Image src={e.image} alt={e.alt ?? ""} fill sizes={compact ? "(min-width: 1024px) 25vw, 50vw" : "(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"} className={cn("object-cover", open && "object-top", href && "transition-transform duration-700 ease-out group-hover:scale-[1.04]")} />
          {e.credit && <Credit credit={e.credit} />}
        </div>
      ) : (
        preview && <div className={cn("grid place-items-center border-b-2 border-dashed text-sm text-foreground/50", aspect, open && "kort mb-6 rounded-3xl border-2")}>Bilde (valgfritt)</div>
      )}
      <div className={cn("flex flex-1 flex-col", open ? "" : compact ? "p-3.5 sm:p-5 lg:p-6" : "p-6")}>
        <Txt as="h3" path={path("title")} look={e.looks?.title} value={e.title} placeholder="Tittel" preview={preview} className={cn("font-serif", open ? "text-3xl leading-tight" : compact ? "text-xl leading-tight sm:text-2xl lg:text-[1.75rem]" : "text-2xl")} />
        {(e.subtitle || preview) && open && <Txt path={path("subtitle")} value={e.subtitle} placeholder="Rolle (valgfritt)" preview={preview} plain className="mt-1 text-xs font-semibold uppercase tracking-[0.15em] text-primary" />}
        <Txt path={path("text")} look={e.looks?.text} value={e.text} placeholder="Tekst" preview={preview} className={cn("leading-relaxed", open ? "mt-4 text-foreground/80" : "mt-2 text-sm text-foreground/70", compact && "hidden sm:block")} />
        {(e.more || (preview && open)) && (
          // Open in the editor, so its paragraphs can be written in
          <details className="group/mer mt-4" open={preview || undefined}>
            <summary className="kort-lenke inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
              <span className="group-open/mer:hidden">Les mer</span>
              <span className="hidden group-open/mer:inline">Vis mindre</span>
              <ChevronDown className="h-4 w-4 transition-transform group-open/mer:rotate-180" aria-hidden />
            </summary>
            <Txt multiline path={path("more")} value={e.more} placeholder="Mer om dette (valgfritt), vises når man trykker «Les mer»" preview={preview} className="mt-4 space-y-4 leading-relaxed text-foreground/75" />
          </details>
        )}
        {href && (
          <span className="kort-lenke mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium">
            <Txt as="span" path={path("cta")} value={e.cta} fallback="Les mer" placeholder="Les mer" preview={preview} plain />
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
        )}
      </div>
    </>
  );
  const className = open
    ? "group flex h-full w-full flex-col"
    : cn("kort group flex h-full w-full flex-col overflow-hidden rounded-3xl border bg-card text-card-foreground shadow-sm", href && "transition-all duration-300 hover:-translate-y-1 hover:shadow-lg");
  // In the editor the card is not a link, so its texts can be written in
  if (href && !preview)
    return (
      <Link {...mark} href={href} {...externalLinkProps(href)} className={className}>
        {body}
      </Link>
    );
  return (
    <div {...mark} className={className}>
      {body}
    </div>
  );
}

/** A list (Ryan 2026-11-26): numbered steps with a title, ticks, or numbers with lines between */
function List({ e, preview, mark, path, onColour }: { e: Extract<SiteElement, { kind: "liste" }>; preview: boolean; mark: Record<string, string>; path: (field: string) => string; onColour: boolean }) {
  const items = e.items.map((it, n) => ({ ...it, n })).filter((it) => preview || it.text.trim() || it.title?.trim());
  if (!items.length) return null;
  const style = e.style ?? "hake";
  const text = (n: number, value: string, className: string) => <Txt as="span" path={path(`items.${n}.text`)} value={value} placeholder="Skriv punktet" preview={preview} className={className} />;
  if (style === "steg")
    return (
      <ol {...mark} className="w-full space-y-5">
        {items.map((it, i) => (
          <li key={it.n} className="flex gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/30 font-serif text-lg text-primary" aria-hidden>
              {i + 1}
            </span>
            <div>
              <Txt as="h3" path={path(`items.${it.n}.title`)} value={it.title} placeholder="Steget" preview={preview} className="font-semibold" />
              <Txt path={path(`items.${it.n}.text`)} value={it.text} placeholder="Hva som skjer" preview={preview} className={cn("mt-0.5 text-sm leading-relaxed", onColour ? "opacity-80" : "text-foreground/70")} />
            </div>
          </li>
        ))}
      </ol>
    );
  if (style === "tall")
    return (
      <ol {...mark} className="w-full border-t border-border/70">
        {items.map((it, i) => (
          <li key={it.n} className="flex items-baseline gap-5 border-b border-border/70 py-4">
            <span className="font-serif text-xl tabular-nums text-primary" aria-hidden>
              {String(i + 1).padStart(2, "0")}
            </span>
            {text(it.n, it.text, "text-lg")}
          </li>
        ))}
      </ol>
    );
  return (
    <ul {...mark} className="w-full space-y-3">
      {items.map((it) => (
        <li key={it.n} className="flex gap-3">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Check className="h-3 w-3" aria-hidden />
          </span>
          {text(it.n, it.text, onColour ? "" : "text-foreground/85")}
        </li>
      ))}
    </ul>
  );
}

/** Whether visitors see it: a text with words, a button that goes somewhere, a video that plays */
const shows = (e: SiteElement) =>
  e.kind === "tekst"
    ? Boolean(e.text.trim())
    : e.kind === "knapp"
      ? Boolean(e.label.trim() && safeHref(e.href))
      : e.kind === "video"
        ? Boolean(videoSource(e.url))
        : e.kind === "kort"
          ? Boolean(e.title.trim() || e.text?.trim() || e.image)
          : e.kind === "liste"
            ? e.items.some((i) => i.text.trim() || i.title?.trim())
            : Boolean(e.src);

async function Block({ b, ctx }: { b: SiteBlock; ctx: BlockContext }) {
  const { c, settings, modules, preview } = ctx;
  // The colour fields (bg-primary) are dark unless the business chose a light colour (brand-style.ts)
  const brandDark = !/^#[0-9a-f]{6}$/i.test(settings.brand?.themeColor ?? "") || readableOn(settings.brand!.themeColor!) === "#ffffff";
  const button = b.button && liveLinks([b.button], modules)[0];
  const items = (b.items ?? []).filter((i) => preview || i.title.trim() || i.text?.trim());
  const item = (n: number, f: "title" | "text" | "meta") => `block:${b.id}:items.${n}.${f}`;

  switch (b.type) {
    case "tekst-bilde": {
      // A wide picture and a narrow text (SiteBlock.imageSize)
      const big = b.imageSize === "stor" && Boolean(b.image);
      return (
        <section {...edit(b)} data-bildeside={b.imageSide} className={cn(wrap, "grid items-center gap-10", big ? "md:grid-cols-12 md:gap-6" : "md:grid-cols-2 md:gap-14 lg:gap-20")}>
          {b.image ? (
            <div className={cn("relative", b.imageSide === "hoyre" && "md:order-2", big && "md:row-start-1", big && (b.imageSide === "hoyre" ? "md:col-span-6 md:col-start-7 min-[68.8125rem]:col-span-7 min-[68.8125rem]:col-start-6" : "md:col-span-6 md:col-start-1 min-[68.8125rem]:col-span-7"), b.image2 && "pb-8 md:pb-10")}>
              <Photo
                src={b.image}
                alt={b.imageAlt}
                credit={b.imageCredit}
                sizes="(min-width: 768px) 50vw, 100vw"
                className={cn(b.imageShape === "staende" ? "aspect-[4/5] [&_img]:object-top" : b.imageShape === "bue" ? "bilde-bue aspect-[4/5]" : "aspect-[4/3]", b.image2 && "w-[84%] md:w-[78%]")}
              />
              {/* A second, smaller picture over its corner (Ryan 2026-11-26) */}
              {b.image2 && (
                <div className="absolute bottom-0 right-0 aspect-[4/5] w-[44%] overflow-hidden rounded-2xl border-[6px] border-[var(--background)] md:-bottom-4 md:w-[38%] md:border-[10px]" style={{ borderColor: "var(--flate-bg, var(--background))" }}>
                  <Image src={b.image2} alt={b.image2Alt ?? ""} fill sizes="(min-width: 768px) 20vw, 44vw" className="object-cover" />
                </div>
              )}
              {/* A few words on the picture (Ryan 2026-11-26) */}
              {b.imageCaption && <Txt path={`block:${b.id}:imageCaption`} value={b.imageCaption} placeholder="Tekst på bildet" preview={preview} plain className="absolute bottom-4 left-4 z-10 rounded-full bg-background/85 px-4 py-2 text-xs font-medium text-foreground backdrop-blur-sm" />}
            </div>
          ) : (
            preview && <div className={cn("kort grid place-items-center rounded-3xl border-2 border-dashed text-sm text-foreground/60", b.imageShape === "staende" ? "aspect-[4/5]" : "aspect-[4/3]", b.imageSide === "hoyre" && "md:order-2")}>Velg et bilde</div>
          )}
          <div className={cn(big && "md:row-start-1", big && (b.imageSide === "hoyre" ? "md:col-span-5 md:col-start-1 min-[68.8125rem]:col-span-4" : "md:col-span-5 md:col-start-8 min-[68.8125rem]:col-span-4 min-[68.8125rem]:col-start-9")) || undefined}>
            <Eyebrow b={b} preview={preview} />
            <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} placeholder="Skriv en overskrift" preview={preview} className={heading} />
            <Txt multiline path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv teksten her" preview={preview} className="mt-5 space-y-4 leading-relaxed text-foreground/80" />
            {button && (
              <Button asChild size="lg" className="mt-7 rounded-full">
                <Link href={button.href} {...externalLinkProps(button.href)}>{button.label}</Link>
              </Button>
            )}
            <Elements b={b} preview={preview} />
          </div>
        </section>
      );
    }
    case "tekst":
      // To the left, the heading as a big introduction and the text under it (a customer's Gården)
      if (b.layout === "ingress")
        return (
          <section {...edit(b)} className={cn(wrap, "md:py-24")}>
            <div className="max-w-4xl">
              <Eyebrow b={b} preview={preview} />
              <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} placeholder="Skriv innledningen" preview={preview} className="font-serif text-[clamp(30px,3.6vw,54px)] font-normal leading-[1.14] tracking-tight text-balance" />
              <Txt multiline path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv mer (valgfritt)" preview={preview} className="mt-8 max-w-2xl space-y-4 text-lg leading-relaxed text-foreground/80" />
              {button && (
                <Button asChild size="lg" className="mt-7 rounded-full">
                  <Link href={button.href} {...externalLinkProps(button.href)}>{button.label}</Link>
                </Button>
              )}
              <Elements b={b} preview={preview} />
            </div>
          </section>
        );
      // The heading on one side and the text on the other (Ryan 2026-11-26)
      if (b.layout === "side")
        return (
          <section {...edit(b)} className={cn(wrap, "grid gap-10 md:grid-cols-2 lg:gap-20")}>
            <div>
              <Eyebrow b={b} preview={preview} />
              <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} placeholder="Skriv en overskrift" preview={preview} className="font-serif text-3xl font-normal leading-snug text-balance md:text-4xl" />
            </div>
            <div>
              <Txt multiline path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv teksten her (valgfritt)" preview={preview} className="space-y-4 leading-relaxed text-foreground/80" />
              {button && (
                <Button asChild size="lg" className="mt-7 rounded-full">
                  <Link href={button.href} {...externalLinkProps(button.href)}>{button.label}</Link>
                </Button>
              )}
              <Elements b={b} preview={preview} />
            </div>
          </section>
        );
      return (
        <section {...edit(b)} className={wrap}>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow b={b} preview={preview} />
            <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} placeholder="Skriv en overskrift" preview={preview} className={heading} />
            <Txt multiline path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv teksten her" preview={preview} className="mt-5 space-y-4 text-lg leading-relaxed text-foreground/80" />
            {button && (
              <Button asChild size="lg" className="mt-7 rounded-full">
                <Link href={button.href} {...externalLinkProps(button.href)}>{button.label}</Link>
              </Button>
            )}
            <Elements b={b} preview={preview} center />
          </div>
        </section>
      );
    case "punkter":
      return (
        <section {...edit(b)} className="seksjon-bg bg-secondary/60">
          <div className={wrap}>
            <Head b={b} preview={preview} center withText={false} />
            <ul className={cn("grid gap-4 sm:grid-cols-2", items.length % 3 === 0 || items.length > 4 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
              {items.map((i, n) => (
                <li key={n} className="kort rounded-3xl border bg-card p-6">
                  <Txt as="h3" path={item(n, "title")} look={i.looks?.title} value={i.title} placeholder="Overskrift" preview={preview} className="font-serif text-2xl" />
                  <Txt path={item(n, "text")} look={i.looks?.text} value={i.text} placeholder="Tekst" preview={preview} className="mt-2 text-sm leading-relaxed text-foreground/70" />
                </li>
              ))}
            </ul>
            <Elements b={b} preview={preview} center />
          </div>
        </section>
      );
    case "galleri":
      // A row to swipe, with a counter and arrows (Ryan 2026-11-26: a customer's «Fra gården»)
      if (b.layout === "karusell" && (b.images ?? []).length > 0)
        return (
          <section {...edit(b)} className={wrap}>
            <GalleryStrip
              label={b.title || "Bilder"}
              shots={(b.images ?? []).map((src, i) => ({ src, alt: b.alts?.[i] ?? "" }))}
              head={
                <>
                  <Eyebrow b={b} preview={preview} />
                  <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} placeholder="Skriv en overskrift" preview={preview} className={heading} />
                </>
              }
            />
            <Elements b={b} preview={preview} />
          </section>
        );
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} withText={false} />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(b.images ?? []).map((src) => (
              <li key={src}>
                <Photo src={src} alt={b.alts?.[(b.images ?? []).indexOf(src)]} sizes="(min-width: 768px) 25vw, 50vw" className="aspect-square rounded-2xl" />
              </li>
            ))}
            {preview && !(b.images ?? []).length && (
              <li className="col-span-full grid h-40 place-items-center rounded-2xl border-2 border-dashed text-sm text-foreground/60">Legg til bilder i innstillingene for seksjonen</li>
            )}
          </ul>
          <Elements b={b} preview={preview} />
        </section>
      );
    case "omtaler": {
      // Ryan 2026-11-26 (a customer's reviews from Google, for everyone): stars, where each is from, the rating
      // where they are, and «rull»: a row that scrolls by on its own (still in the editor, so it can be written in)
      const s = b.summary;
      const rated = items.some((i) => i.rating);
      const review = (i: (typeof items)[number], n: number, copy = 0) => (
        <li key={`${copy}-${n}`} className={cn("kort flex flex-col rounded-3xl border border-border/70 bg-card p-6 shadow-sm", b.layout === "rull" && !preview && "w-[300px] md:w-[360px]")}>
          {i.rating ? <Stars rating={i.rating} /> : !rated && <Quote className="h-6 w-6 text-primary" aria-hidden />}
          <blockquote className={cn("mt-4 flex-1 leading-relaxed text-foreground/85", rated && "line-clamp-6 text-[15px]")}>
            «<Txt as="span" path={item(n, "text")} look={i.looks?.text} value={i.text} placeholder="Hva de sa" preview={preview} />»
          </blockquote>
          <div className={cn("mt-5 flex items-center gap-3", rated && "border-t pt-4")}>
            {rated && (
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-serif text-lg", AVATARS[n % AVATARS.length])} aria-hidden>
                {i.title.trim().charAt(0)}
              </span>
            )}
            <div className="text-sm">
              <Txt path={item(n, "title")} look={i.looks?.title} value={i.title} placeholder="Hvem sa det" preview={preview} className="font-semibold" />
              {(i.meta || (preview && rated)) && <Txt path={item(n, "meta")} value={i.meta} placeholder="Hvor og når, for eksempel «Google · mars 2025»" preview={preview} plain className="text-xs text-muted-foreground" />}
            </div>
          </div>
        </li>
      );
      return (
        <section {...edit(b)} className={cn("luft py-14 md:py-20", b.layout === "rull" && "overflow-hidden")}>
          <div className="container mx-auto px-4">
            <Head b={b} preview={preview} center withText={false} />
            {s && (
              <p className="-mt-4 mb-10 text-center md:-mt-8 md:mb-14">
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2.5 rounded-full border bg-card px-4 py-2 text-sm shadow-sm transition-colors hover:bg-secondary">
                  <span className="font-semibold">{s.rating.toLocaleString("nb-NO")}</span>
                  <Stars rating={s.rating} />
                  <span className="text-foreground/70">
                    {s.count} {s.count === 1 ? "anmeldelse" : "anmeldelser"} på {s.source}
                  </span>
                </a>
              </p>
            )}
          </div>
          {b.layout === "rull" && !preview ? (
            <div className="marquee flex [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
              {[0, 1, 2].map((copy) => (
                <ul key={copy} aria-hidden={copy > 0} className="marquee-track flex shrink-0 items-stretch gap-4 py-2 pr-4 md:gap-6 md:pr-6" style={{ animationDuration: "80s" }}>
                  {items.map((i, n) => review(i, n, copy))}
                </ul>
              ))}
            </div>
          ) : (
            <div className="container mx-auto px-4">
              <ul className={cn("grid gap-4 md:grid-cols-2", items.length > 2 && "lg:grid-cols-3")}>{items.map((i, n) => review(i, n))}</ul>
            </div>
          )}
          <div className="container mx-auto px-4 text-center">
            {button && <More href={button.href}>{button.label}</More>}
            <Elements b={b} preview={preview} center />
          </div>
        </section>
      );
    }
    case "faq":
      return (
        <section {...edit(b)} className={wrap}>
          <div className="mx-auto max-w-3xl">
            <Head b={b} preview={preview} withText={false} />
            <div className="divide-y border-y">
              {items.map((i, n) => (
                // Open in the editor, so the answers can be written in
                <details key={n} open={preview} className="group py-4">
                  <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">
                    <Txt as="span" path={item(n, "title")} look={i.looks?.title} value={i.title} placeholder="Spørsmål" preview={preview} />
                  </summary>
                  <Txt path={item(n, "text")} look={i.looks?.text} value={i.text} placeholder="Svar" preview={preview} className="mt-2 leading-relaxed text-foreground/75" />
                </details>
              ))}
            </div>
            <Elements b={b} preview={preview} />
          </div>
        </section>
      );
    case "kolonner":
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} />
          <Elements b={{ ...b, columns: b.columns ?? 2 }} preview={preview} />
          {preview && !(b.elements ?? []).length && (
            <div className="kort mt-8 grid h-40 place-items-center rounded-3xl border-2 border-dashed px-6 text-center text-sm text-foreground/60">Trykk «Legg til» i verktøylinjen for seksjonen for å legge inn tekst, bilder og kort</div>
          )}
        </section>
      );
    case "cta":
      return (
        <Banner b={b} dark={brandDark} preview={preview} title={`Velkommen til ${c.BRAND_NAME}`} text={b.text} button={button ?? { label: "Kontakt oss", href: "/kontakt" }}>
          <Elements b={b} preview={preview} onColour />
        </Banner>
      );
    case "om-oss": {
      const about = settings.content?.about;
      const offers = settings.content?.offers ?? [];
      if (!about?.text && !offers.length && !preview) return null;
      return (
        <section {...edit(b)} className={cn(wrap, "grid gap-10 md:grid-cols-2")}>
          <div>
            <p className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">Om oss</p>
            <Txt as="h2" path="about:title" hide={about?.hide?.includes("title")} look={about?.looks?.title} value={about?.title} fallback={`Velkommen til ${c.BRAND_NAME}`} placeholder="Skriv en overskrift" preview={preview} className={heading} />
            <Txt multiline path="about:text" hide={about?.hide?.includes("text")} look={about?.looks?.text} value={about?.text} placeholder="Fortell hvem dere er" preview={preview} className="mt-5 space-y-4 leading-relaxed text-foreground/80" />
            {isPathEnabled("/om-oss", modules) && <More href="/om-oss">Les mer om oss</More>}
            <Elements b={b} preview={preview} />
          </div>
          {offers.length > 0 && (
            <ul className="space-y-3 self-center">
              {offers.map((o) => (
                <li key={o} className="kort rounded-2xl border bg-card px-5 py-4">
                  {o}
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    }
    case "kontakt":
      // The address, phone and e-mail in a dark card, with a button (a customer's Om oss, Ryan 2026-11-26)
      // The contact details beside a map (Ryan 2026-11-26: a customer's «Besøk oss»)
      if (b.layout === "kart") {
        const rows = [
          c.ADDRESS && { label: "Adresse", value: c.ADDRESS, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.ADDRESS)}`, edit: "address" },
          c.PHONE && { label: "Telefon", value: c.PHONE, href: `tel:${c.PHONE.replace(/\s/g, "")}`, edit: "phone" },
          c.EMAIL && { label: "E-post", value: c.EMAIL, href: `mailto:${c.EMAIL}`, edit: "email" },
        ].filter((r): r is { label: string; value: string; href: string; edit: string } => Boolean(r));
        return (
          <section {...edit(b)} className={cn(wrap, "grid items-center gap-10 md:grid-cols-12 md:gap-6")}>
            <div className="flex flex-col items-start gap-6 md:col-span-5">
              <div>
                <Eyebrow b={b} preview={preview} />
                <Txt as={titleTag(b)} path={`block:${b.id}:title`} look={b.looks?.title} value={b.title} fallback="Finn oss" placeholder="Finn oss" preview={preview} className={heading} />
              </div>
              <dl className="w-full space-y-3.5">
                {rows.map((r) => (
                  <div key={r.label} className="grid grid-cols-[100px_minmax(0,1fr)] gap-4 border-b pb-3.5 md:grid-cols-[116px_minmax(0,1fr)]">
                    <dt className="pt-1 text-[12.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{r.label}</dt>
                    <dd>
                      <a data-edit={r.edit} href={r.href} {...externalLinkProps(r.href)} className="underline decoration-border underline-offset-4 hover:decoration-current">
                        {r.value}
                      </a>
                    </dd>
                  </div>
                ))}
              </dl>
              {button && (
                <Button asChild size="lg" className="rounded-full">
                  <Link href={button.href} {...externalLinkProps(button.href)}>
                    <ButtonIcon look={button.look} /> {button.label}
                  </Link>
                </Button>
              )}
              <Elements b={b} preview={preview} />
            </div>
            <div className="md:col-span-6 md:col-start-7">{c.ADDRESS ? <MapEmbed address={c.ADDRESS} /> : preview && <p className="text-sm text-foreground/60">Legg inn adressen under Kontakt, så vises kartet her.</p>}</div>
          </section>
        );
      }
      if (b.layout === "kort") {
        // In the footer's colour, when the owner chose one
        const own = footerLook(settings);
        const style = own ? ({ "--footer": own.style.background, "--footer-foreground": own.style.color } as React.CSSProperties) : undefined;
        return (
          <section {...edit(b)} className="container mx-auto px-4 py-10 md:py-14">
            <div data-header-dark style={style} className="kort grid gap-8 rounded-3xl bg-footer px-6 py-10 text-footer-foreground md:grid-cols-[1fr_auto] md:items-center md:px-12 md:py-14">
              <div>
                <Txt as="h2" path={`block:${b.id}:title`} look={b.looks?.title} value={b.title} fallback="Finn oss" placeholder="Skriv en overskrift" preview={preview} className="mb-5 font-serif text-3xl font-normal md:text-4xl" />
                <ul className="space-y-2 text-footer-foreground/80">
                  {c.ADDRESS && (
                    <li className="flex items-center gap-3">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden /> <span data-edit="address">{c.ADDRESS}</span>
                    </li>
                  )}
                  {c.PHONE && (
                    <li className="flex items-center gap-3">
                      <Phone className="h-4 w-4 shrink-0" aria-hidden />
                      <a data-edit="phone" href={`tel:${c.PHONE.replace(/\s/g, "")}`} className="hover:text-footer-foreground hover:underline">
                        {c.PHONE}
                      </a>
                    </li>
                  )}
                  {c.EMAIL && (
                    <li className="flex items-center gap-3">
                      <Mail className="h-4 w-4 shrink-0" aria-hidden />
                      <a data-edit="email" href={`mailto:${c.EMAIL}`} className="hover:text-footer-foreground hover:underline">
                        {c.EMAIL}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
              {button && (
                <Button asChild size="lg" className="shrink-0 bg-footer-foreground text-footer hover:bg-footer-foreground/90">
                  <Link href={button.href} {...externalLinkProps(button.href)}>
                    <ButtonIcon look={button.look} /> {button.label}
                  </Link>
                </Button>
              )}
              <div className="md:col-span-2 empty:hidden">
                <Elements b={b} preview={preview} onColour />
              </div>
            </div>
          </section>
        );
      }
      return (
        <div {...edit(b)}>
          <Contact c={c} heading={<Txt as="span" path={`block:${b.id}:title`} look={b.looks?.title} value={b.title} fallback="Finn oss" placeholder="Finn oss" preview={preview} plain />} />
          {button && (
            <div className="container mx-auto -mt-8 px-4 pb-14 md:-mt-12 md:pb-20">
              <Button asChild size="lg" className="rounded-full">
                <Link href={button.href} {...externalLinkProps(button.href)}>{button.label}</Link>
              </Button>
            </div>
          )}
          {(b.elements ?? []).length > 0 && (
            <div className="container mx-auto px-4 pb-14 md:pb-20">
              <Elements b={b} preview={preview} />
            </div>
          )}
        </div>
      );
    case "snarveier": {
      const cards = [
        { href: "/behandlinger", title: wordsFor(settings).Services, text: `Se ${wordsFor(settings).services} og prisene våre.` },
        { href: "/produkter", title: "Nettbutikk", text: "Handle hos oss på nett." },
        { href: "/gavekort", title: "Gavekort", text: "Gi bort et gavekort." },
        { href: "/kundeklubb", title: c.CLUB_NAME || "Kundeklubb", text: "Bli medlem og få tilbud først." },
        { href: "/kampanjer/behandlinger", title: "Kampanjer", text: "Se tilbudene våre akkurat nå." },
        { href: "/blogg", title: "Blogg", text: "Les artiklene våre." },
      ].filter((card) => isPathEnabled(card.href, modules));
      if (!cards.length) return preview ? <Empty b={b} text="Slå på en funksjon for å få snarveier hit." /> : null;
      return (
        <section {...edit(b)} className="seksjon-bg bg-secondary/60">
          <div className={cn(wrap, "grid gap-4 sm:grid-cols-2", cards.length === 3 || cards.length > 4 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
            {cards.map((card) => (
              <Link key={card.href} href={card.href} className="kort group rounded-3xl border bg-card p-6 transition-colors hover:bg-background">
                <h2 className="font-serif text-2xl">{card.title}</h2>
                <p className="mt-2 text-sm text-foreground/70">{card.text}</p>
                <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium">
                  Gå videre <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
          {(b.elements ?? []).length > 0 && (
            <div className="container mx-auto -mt-8 px-4 pb-14 md:-mt-12 md:pb-20">
              <Elements b={b} preview={preview} />
            </div>
          )}
        </section>
      );
    }
    case "behandlinger": {
      const groups = await getTreatmentGroups();
      if (!groups.length) return preview ? <Empty b={b} text={`Legg inn ${wordsFor(settings).services} under ${wordsFor(settings).Services} i administrasjonen, så vises de her.`} /> : null;
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title={wordsFor(settings).Services} />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.slice(0, 6).map((g) => {
              const from = Math.min(...g.treatments.map(lowestPrice));
              const more = g.treatments.length > 1 || g.treatments.some(hasFromPrice);
              return (
                <li key={g.slug}>
                  <Link href={`/behandlinger#${g.slug}`} className="kort group block h-full rounded-3xl border bg-card p-6 transition-colors hover:bg-secondary/60">
                    <h3 className="font-serif text-2xl">{g.name}</h3>
                    <p className="mt-2 text-sm text-foreground/70">
                      {g.treatments.length} {g.treatments.length === 1 ? wordsFor(settings).service : wordsFor(settings).services}
                      {Number.isFinite(from) && from > 0 && ` · ${more ? "fra " : ""}${formatPrice(from)}`}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
          <More href="/behandlinger">{`Se alle ${wordsFor(settings).services} og priser`}</More>
          <Elements b={b} preview={preview} />
        </section>
      );
    }
    case "produkter": {
      // Cards that sell with their sizes are bigger: three across (ShopLook.buyOnCard, Ryan 2026-11-26)
      const buy = Boolean(settings.shopLook?.buyOnCard);
      const products = await getFeaturedProducts(buy ? 3 : 4);
      if (!products.length) return preview ? <Empty b={b} text="Legg inn varer under Butikk → Produkter, så vises de her." /> : null;
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title="Fra nettbutikken" />
          <div className={buy ? "grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8" : "grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4"}>
            {products.map((p) => (
              <ProductCard key={p.id} product={toCardProduct(p, settings.shopLook)} />
            ))}
          </div>
          <More href="/produkter">Se hele nettbutikken</More>
          <Elements b={b} preview={preview} />
        </section>
      );
    }
    case "bestill":
      return <Banner b={b} dark={brandDark} preview={preview} icon={CalendarCheck} title="Bestill time" text="Finn en tid som passer, og bestill på nett." button={{ label: "Bestill time", href: c.BOOKING_URL || "/bestill" }} >
        <Elements b={b} preview={preview} onColour />
      </Banner>;
    case "kurs": {
      // The next courses with seats left (docs/kurs.md)
      const upcoming = (await listCourses({ published: true })).slice(0, 3);
      if (!upcoming.length) return preview ? <Empty b={b} text="Lag et kurs under Kurs i administrasjonen og publiser det, så vises det her." /> : null;
      const day = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title="Kurs" />
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {upcoming.map(({ course, sessions }) => {
              const next = sessions.find((s) => s.startsAt.getTime() > Date.now());
              return (
                <li key={course.id}>
                  <Link href={`/kurs/${course.slug}`} className="flex h-full flex-col rounded-2xl border bg-card p-5 transition-colors hover:border-primary/40">
                    <span className="font-serif text-2xl">{course.title}</span>
                    {next && <span className="mt-1 text-sm text-foreground/70">{course.kind === "rekke" ? `${sessions.length} ganger, fra ` : ""}{day.format(next.startsAt)}</span>}
                    <span className="mt-auto pt-4 text-sm font-medium">{course.priceOre ? formatPrice(course.priceOre / 100) : "Gratis"}{course.kind === "fast" ? " per gang" : ""}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-6">
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/kurs">Alle kurs</Link>
            </Button>
          </div>
        </section>
      );
    }
    case "gavekort":
      return <Banner b={b} dark={brandDark} preview={preview} icon={Gift} title="Gi bort et gavekort" text={`Et gavekort fra ${c.BRAND_NAME}, som du får med en gang.`} button={{ label: "Kjøp gavekort", href: "/gavekort" }} >
        <Elements b={b} preview={preview} onColour />
      </Banner>;
    case "kundeklubb":
      return <Banner b={b} dark={brandDark} preview={preview} icon={Users} title={c.CLUB_NAME || "Bli medlem"} text="Det er gratis, og du får tilbud og nyheter før alle andre." button={{ label: "Bli medlem", href: "/kundeklubb" }} >
        <Elements b={b} preview={preview} onColour />
      </Banner>;
    case "kampanjer": {
      const cards = await homeCampaignCards();
      if (!cards.length) return preview ? <Empty b={b} text="Lag en kampanje under Markedsføring → Kampanjer og velg «Vis på forsiden», så vises den her." /> : null;
      return (
        // The cards with pictures in a row that can be scrolled (as a customer's, Ryan 2026-11-26)
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title="Kampanjer" />
          <div className="-mt-8">
            <CampaignCarousel label={b.title || "Kampanjer"}>
              {cards.map((card, i) => (
                <li key={card.key} className="w-[72%] shrink-0 snap-start sm:w-[16rem] lg:w-[17rem]">
                  <CampaignCard card={card} priority={i < 2} />
                </li>
              ))}
            </CampaignCarousel>
          </div>
          <Elements b={b} preview={preview} />
        </section>
      );
    }
    case "blogg": {
      const articles = (await listPublishedArticles()).slice(0, 3);
      if (!articles.length) return preview ? <Empty b={b} text="Skriv den første artikkelen under Nettside → Blogg, så vises den her." /> : null;
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title="Siste fra bloggen" />
          <ul className="grid gap-6 md:grid-cols-3">
            {articles.map((a) => (
              <li key={a.slug}>
                <Link href={`/blogg/${a.slug}`} className="group block">
                  {a.image && <Photo src={a.image} sizes="(min-width: 768px) 33vw, 100vw" className="aspect-[16/10]" />}
                  <h3 className="mt-4 font-serif text-2xl group-hover:underline">{a.title}</h3>
                  {a.excerpt && <p className="mt-2 line-clamp-3 text-sm text-foreground/70">{a.excerpt}</p>}
                </Link>
              </li>
            ))}
          </ul>
          <More href="/blogg">Les flere artikler</More>
          <Elements b={b} preview={preview} />
        </section>
      );
    }
    case "sitat":
      // A big quote, with a few paragraphs side by side under it (a customer's philosophy, Ryan 2026-11-26)
      return (
        <section {...edit(b)} className={wrap}>
          <div className="mx-auto max-w-4xl">
            <Eyebrow b={b} preview={preview} className="mb-5" />
            <blockquote className="mb-10 font-serif text-3xl leading-snug text-balance md:mb-14 md:text-[2.75rem]">
              «<Txt as="span" path={`block:${b.id}:title`} look={b.looks?.title} value={b.title} placeholder="Skriv sitatet" preview={preview} />»
            </blockquote>
            <Txt multiline path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv avsnittene under (en tom linje mellom hvert)" preview={preview} className="grid gap-6 leading-relaxed text-foreground/75 md:grid-cols-3 md:gap-10" />
            <Elements b={b} preview={preview} />
          </div>
        </section>
      );
    case "utstilling": {
      // The products chosen for it, in the shop's order (Ryan 2026-11-26: a customer's «Sortene»)
      const items = (await getProducts()).filter((p) => p.showcase);
      if (!items.length) return preview ? <Empty b={b} text="Velg «Vis i utstillingen på forsiden» på produktene under Butikk → Produkter, så vises de her." /> : null;
      const count = COUNT_WORDS[items.length] ?? String(items.length);
      const title = b.title?.replace("{antall}", count);
      return (
        <section {...edit(b)} className="pt-14 md:pt-20">
          <div className="container mx-auto mb-10 grid items-end gap-4 px-4 md:mb-16 md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] md:gap-10">
            <div>
              <Eyebrow b={b} preview={preview} />
              <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={title} fallback={`${count} produkter`} placeholder="Skriv en overskrift" preview={preview} className={heading} />
            </div>
            <Txt path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv en kort tekst (valgfritt)" preview={preview} className="max-w-[36ch] pb-2 text-lg leading-relaxed text-foreground/80" />
          </div>
          <ProductShowcase
            items={items.map((p) => ({ slug: p.slug, name: p.name, tagline: p.tagline, facts: p.facts, badge: p.badge, color: p.color, inkColor: p.inkColor, image: p.images[0] ?? "" }))}
            button={{ label: button?.label || "Se produktet", href: button?.href || "/produkter" }}
          />
          <div className="container mx-auto px-4">
            <Elements b={b} preview={preview} />
          </div>
        </section>
      );
    }
    case "nyhetsbrev":
      // Sign-up for the newsletter alone, without the club (Ryan 2026-11-26: a customer's)
      return (
        <section {...edit(b)} className={cn(wrap, "grid items-end gap-8 md:grid-cols-2 md:gap-14")}>
          <div>
            <Eyebrow b={b} preview={preview} />
            <Txt as={titleTag(b)} path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} fallback="Få nyheter fra oss" placeholder="Skriv en overskrift" preview={preview} className={heading} />
            <Txt path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv en kort tekst (valgfritt)" preview={preview} className="mt-4 max-w-xl leading-relaxed text-foreground/80" />
          </div>
          <NewsletterForm preview={preview} />
          <div className="md:col-span-2 empty:hidden">
            <Elements b={b} preview={preview} />
          </div>
        </section>
      );
    case "merker": {
      // The brands in the shop, in a row that scrolls by on its own (a customer's, Ryan 2026-11-26)
      const brands = await getBrands();
      if (!brands.length) return preview ? <Empty b={b} text="Legg inn merker på produktene under Butikk → Produkter, så vises de her." /> : null;
      return (
        <section {...edit(b)} aria-label="Merker vi forhandler" className="overflow-hidden border-y bg-background">
          <div className="marquee flex py-8 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] md:py-10">
            {[0, 1, 2, 3].map((copy) => (
              <ul key={copy} aria-hidden={copy > 0} className="marquee-track flex shrink-0 items-center gap-12 pr-12 md:gap-20 md:pr-20">
                {brands.map((brand) => (
                  <li key={brand.slug}>
                    <Link href={`/merker/${brand.slug}`} tabIndex={copy > 0 ? -1 : undefined} className="whitespace-nowrap font-serif text-xl text-muted-foreground transition-colors hover:text-foreground md:text-2xl">
                      {brand.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
          {(b.elements ?? []).length > 0 && (
            <div className="container mx-auto px-4 pb-10">
              <Elements b={b} preview={preview} />
            </div>
          )}
        </section>
      );
    }
    case "instagram": {
      // The newest posts (src/lib/instagram.ts), with a button to the profile (a customer's, Ryan 2026-11-26)
      const posts = await getInstagramPosts();
      if (!posts.length && !c.INSTAGRAM_URL) return preview ? <Empty b={b} text="Legg inn Instagram-kontoen under Nettside, så vises innleggene her." /> : null;
      return (
        <section {...edit(b)} className={cn(wrap, "border-t")}>
          <div className="mb-8 flex flex-col items-center gap-5 text-center md:mb-10 md:flex-row md:items-end md:justify-between md:text-left">
            <div>
              <Txt as="h2" path={`block:${b.id}:title`} hide={b.hide?.includes("title")} look={b.looks?.title} value={b.title} fallback="Følg oss på Instagram" placeholder="Skriv en overskrift" preview={preview} className={cn(heading, "mb-2")} />
              <Txt path={`block:${b.id}:text`} hide={b.hide?.includes("text")} look={b.looks?.text} value={b.text} placeholder="Skriv en kort tekst (valgfritt)" preview={preview} className="text-foreground/70" />
            </div>
            {c.INSTAGRAM_URL && (
              <Button variant="outline" size="lg" asChild>
                <Link href={c.INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
                  <Instagram className="h-4 w-4" aria-hidden />
                  {c.INSTAGRAM_HANDLE || "Instagram"}
                </Link>
              </Button>
            )}
          </div>
          {posts.length > 0 ? (
            <ul className="grid grid-cols-3 gap-1.5 md:gap-3 lg:grid-cols-6">
              {posts.map((post) => (
                <li key={post.id}>
                  <Link href={post.permalink} target="_blank" rel="noopener noreferrer" className="group relative block aspect-square overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:rounded-xl">
                    <Image src={post.imageUrl} alt={post.caption ? post.caption.slice(0, 120) : `Innlegg fra ${c.BRAND_NAME} på Instagram`} fill unoptimized className="object-cover transition-transform duration-500 group-hover:scale-105" />
                    {post.isVideo && <Play className="absolute right-2 top-2 h-4 w-4 fill-white text-white drop-shadow" aria-hidden />}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
                      <Instagram className="h-7 w-7 text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            preview && <p className="kort rounded-3xl border-2 border-dashed px-6 py-10 text-center text-sm text-foreground/60">Innleggene vises her når Instagram er koblet til. Det setter Tuli opp.</p>
          )}
          <Elements b={b} preview={preview} />
        </section>
      );
    }
    // A section a plugin made with the SDK draws itself (src/plugins/<id>/blocks.tsx): the frame is the template's
    default: {
      const view = pluginBlockView((b as SiteBlock).type);
      if (!view) return null;
      const content = await view.render();
      if (!content) return preview ? <Empty b={b} text={view.empty} /> : null;
      return (
        <section {...edit(b)} className={wrap}>
          <Head b={b} preview={preview} title={view.title} />
          {content}
          <Elements b={b} preview={preview} />
        </section>
      );
    }
  }
}

/** The sections in order: those that are on, and whose function is on, each on its background */
export default function Blocks({ blocks, ctx }: { blocks: SiteBlock[]; ctx: BlockContext }) {
  return (
    <>
      {blocks
        // The editor also shows what is hidden, or whose function is off, faded, so it can be brought back
        .filter((b) => ctx.preview || (b.on && blockAvailable(b.type, ctx.modules)))
        .map((b) => {
          const look = surfaceLook(b.bg, ctx.settings.brand?.themeColor);
          const away = !b.on ? "Skjult for besøkende" : !blockAvailable(b.type, ctx.modules) ? "Funksjonen er slått av" : "";
          const inner = look ? (
            <>
              {/* A wavy edge on top, in its own background (Ryan 2026-11-26) */}
              {b.edge === "bolge" && <Wave color={look.style.background as string} flip className="-mb-px" />}
              {/* In «Rolig» a light background is only that: the texts and buttons keep the page's colours */}
              <div className="flate" data-header-dark={look.dark || undefined} style={{ ...(isRolig(ctx.settings) && !look.dark ? { background: look.style.background } : look.style), "--flate-bg": look.style.background } as React.CSSProperties}>
                <Block b={b} ctx={ctx} />
              </div>
            </>
          ) : (
            <Block b={b} ctx={ctx} />
          );
          if (!away) return <Fragment key={b.id}>{inner}</Fragment>;
          return (
            <div key={b.id} data-skjult={away} className="relative opacity-45">
              {inner}
            </div>
          );
        })}
    </>
  );
}
