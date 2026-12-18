import Link from "@/components/admin/Link";
import { count, eq } from "drizzle-orm";
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Gift,
  Globe2,
  GraduationCap,
  Home,
  Info,
  Mail,
  Menu,
  Newspaper,
  Palette,
  PanelBottom,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
} from "lucide-react";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import { getDb, schema } from "@/db";
import { getAdminAccess, requireAdminPage } from "@/lib/auth/admin";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { cn } from "@/lib/utils";
import { siteEditor } from "@/lib/tenant/admin-mode";
import { blocksOf, DEFAULT_NAV, liveLinks, PAGE_TEMPLATES } from "@/lib/tenant/site-design";
import { wordsFor } from "@/lib/tenant/words";
import type { BlockType, TenantModules } from "@/lib/tenant/types";
import { redirect } from "next/navigation";
import { readiness } from "../../funksjoner/readiness-data";
import SiteSwitch from "../SiteSwitch";

export const metadata = { title: "Innstillinger for nettsiden" };
export const dynamic = "force-dynamic";

const EDIT = "/admin/nettside/rediger";

/** Something about a page: a check when it is in place, or an open circle and the link that puts it there */
interface SiteCheck {
  label: string;
  done: boolean;
  fix?: { href: string; label: string };
}

/** One page of the website, as a row in the site map */
interface PageRow {
  id: string;
  icon: typeof FileText;
  label: string;
  /** Its address on the website */
  path?: string;
  /** One line about what it is, or how it stands */
  text: string;
  on: boolean;
  /** On, but not shown to the customers yet (Oversikt → «Synlig for kundene») */
  hidden?: boolean;
  /** The state when it is on, instead of «På» (Forsiden: «Ikke skrevet ennå») */
  state?: { label: string; warn?: boolean };
  /** Switched here: the function's id, or «about» for Om oss; missing = always there */
  toggle?: string;
  /** Why the switch cannot be used now */
  locked?: string;
  checks?: SiteCheck[];
  /** The main thing to do with it, and more */
  open?: { href: string; label: string };
  links?: { href: string; label: string; external?: true }[];
  /** More inside the row, such as the shop's codes and campaigns or the templates */
  extra?: React.ReactNode;
  /** Show `extra` also while it is off (the templates, so they can be seen before switching on) */
  extraWhenOff?: true;
}

/**
 * Admin → Nettside → Innstillinger (Ryan 2026-11-29; until then the Nettside page itself). Two columns:
 *
 * - The site map: every page the website can have, in groups (the pages every site has, sales, services
 *   and bookings, customers and content, own pages). One row each, with its address, how it stands, a
 *   switch where it can be switched here, and a dot when something is missing. A row opens to show what
 *   it needs and has, with the links that put it in place (the menu, the home page, the builder).
 * - Beside it: Bedriften min (the details the site uses); the look, the menu and the footer; the address.
 *
 * Nettside (../page.tsx) is the overview: the builder, drafts, who works on it and what has changed.
 */
export default async function SiteSettingsPage() {
  await requireAdminPage();
  const tenant = await getTenant();
  const s = tenant.settings;
  const editor = siteEditor(tenant);
  // The sites Tuli made have no site map of their own
  if (editor !== "standard") redirect("/admin/nettside");
  const m = tenant.modules;
  const c = s.content ?? {};
  const w = wordsFor(s);
  const db = getDb();
  const payment = Boolean(s.stripeConnect?.active || (await tenantSecret("STRIPE_SECRET_KEY")));
  const [[oldPages], has] = await Promise.all([
    m.pages ? db.select({ n: count() }).from(schema.pages).where(eq(schema.pages.published, true)) : Promise.resolve([{ n: 0 }]),
    readiness(tenant, payment),
  ]);
  const host = s.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const live = tenant.sitePublished;
  // Functions are switched under Innstillinger (roles.ts): a designer sees them, but cannot switch them
  const canSwitch = Boolean((await getAdminAccess())?.areas.includes("innstillinger"));
  const noSwitch = canSwitch ? undefined : "Rollen din kan ikke slå funksjoner av og på. Spør eieren.";
  const look = (path: string) => (live ? path : `/api/forhandsvisning?sti=${encodeURIComponent(path)}`);

  // The website as visitors get it: the menu, the home page's sections, and what is hidden from them
  const nav = s.nav?.items ?? liveLinks(DEFAULT_NAV, m);
  const menu = (href: string): SiteCheck => ({ label: nav.some((l) => l.href === href) ? "I menyen" : "Ikke i menyen", done: nav.some((l) => l.href === href), fix: { href: `${EDIT}?panel=header`, label: "Legg i menyen" } });
  const homeBlocks = blocksOf(c, m);
  const home = (type: BlockType, label = "På forsiden"): SiteCheck => {
    const done = homeBlocks.some((b) => b.type === type && b.on);
    return { label: done ? label : `Ikke ${label.charAt(0).toLowerCase()}${label.slice(1)}`, done, fix: { href: `${EDIT}?seksjon=${type}`, label: "Vis på forsiden" } };
  };
  const hidden = (id: keyof TenantModules) => Boolean(s.hiddenOnSite?.includes(id));
  // The button at the top of the menu: «Bestill time» until the owner sets the menu (rediger/page.tsx)
  const bookButton = s.nav ? Boolean(s.nav.cta && s.nav.cta.show !== false) : Boolean(m.booking);
  const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  // ---- The site map
  const aboutOn = m.about !== false;
  const aboutDone = Boolean(c.about?.text || c.pages?.some((p) => p.slug === "om-oss"));
  const sections = homeBlocks.filter((b) => b.on).length;
  const ownPages = (c.pages ?? []).filter((p) => p.slug !== "om-oss");
  const pageCount = ownPages.length + oldPages.n;
  const templates = PAGE_TEMPLATES.filter((t) => t.id !== "om-oss");

  const groups: { title: string; rows: PageRow[] }[] = [
    {
      title: "Sidene alle nettsider har",
      rows: [
        {
          id: "forsiden",
          icon: Home,
          label: "Forsiden",
          path: "/",
          on: true,
          state: c.hero?.title ? undefined : { label: "Ikke skrevet ennå", warn: true },
          text: `Toppen med overskrift og bilde, og ${counted(sections, "seksjon", "seksjoner")} under.`,
          checks: [{ label: c.hero?.title ? "Overskriften er skrevet" : "Overskriften er ikke skrevet", done: Boolean(c.hero?.title), fix: { href: EDIT, label: "Skriv den" } }],
          open: { href: EDIT, label: "Rediger forsiden" },
        },
        {
          id: "om-oss",
          icon: Info,
          label: "Om oss",
          path: "/om-oss",
          on: aboutOn,
          toggle: "about",
          state: aboutDone ? undefined : { label: "Ikke skrevet ennå", warn: true },
          text: aboutOn ? "Hvem dere er, med tekst og bilde." : "Slått av: siden og lenkene er borte. Teksten er tatt vare på.",
          checks: [{ label: aboutDone ? "Teksten er skrevet" : "Teksten er ikke skrevet", done: aboutDone, fix: { href: `${EDIT}?side=om-oss`, label: "Skriv den" } }, menu("/om-oss")],
          open: { href: `${EDIT}?side=om-oss`, label: "Rediger Om oss" },
        },
        {
          id: "kontakt",
          icon: Phone,
          label: "Kontakt",
          path: "/kontakt",
          on: true,
          state: s.phone && s.address ? undefined : { label: "Mangler kontaktinfo", warn: true },
          text: "Telefon, e-post, adresse og åpningstider, hentet fra Bedriften min.",
          checks: [
            { label: s.phone ? "Telefon" : "Mangler telefon", done: Boolean(s.phone), fix: { href: "/admin/bedriften#kontakt", label: "Legg inn" } },
            { label: s.address ? "Adresse" : "Mangler adresse", done: Boolean(s.address), fix: { href: "/admin/bedriften#kontakt", label: "Legg inn" } },
            { label: s.openingHours?.length ? "Åpningstider" : "Mangler åpningstider", done: Boolean(s.openingHours?.length), fix: { href: "/admin/bedriften#kontakt", label: "Legg inn" } },
          ],
          open: { href: "/admin/bedriften", label: "Endre under Bedriften min" },
        },
      ],
    },
    {
      title: "Salg",
      rows: [
        {
          id: "shop",
          icon: ShoppingBag,
          label: "Nettbutikken",
          path: "/produkter",
          on: Boolean(m.shop),
          hidden: hidden("shop"),
          toggle: "shop",
          text: m.shop ? `${counted(has.products, "vare", "varer")} lagt inn.` : "Selg varer på nettsiden, med betaling og frakt.",
          checks: [
            { label: payment ? "Betaling med kort er satt opp" : "Betaling med kort er ikke satt opp", done: payment, fix: { href: "/admin/betaling", label: "Sett opp" } },
            { label: s.shipping.setAt ? "Fraktprisen er satt" : "Fraktprisen er ikke satt", done: Boolean(s.shipping.setAt), fix: { href: "/admin/frakt", label: "Sett frakt" } },
            { label: has.products ? counted(has.products, "vare", "varer") : "Ingen varer ennå", done: has.products > 0, fix: { href: "/admin/produkter/ny", label: "Legg inn varer" } },
            menu("/produkter"),
          ],
          open: { href: `${EDIT}?side=butikk`, label: "Tilpass butikken" },
          links: [{ href: look("/produkter"), label: "Se butikken", external: true }, { href: "/admin/produkter", label: "Produktene" }],
          extra: (
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                { id: "discountCodes", label: "Rabattkoder", on: Boolean(m.discountCodes), text: m.discountCodes ? `${counted(has.codes, "kode", "koder")}, i handlekurven` : "Et felt for koden i handlekurven", href: "/admin/rabattkoder" },
                { id: "campaigns", label: "Kampanjer", on: Boolean(m.campaigns), text: m.campaigns ? `${counted(has.campaigns, "kampanje", "kampanjer")}, pris på varene` : "Rabatt på varer i en periode", href: "/admin/kampanjer" },
              ].map((x) => (
                <li key={x.id} className="flex items-center gap-3 rounded-xl border border-foreground/10 bg-white/50 px-3 py-2">
                  <Tag className="h-4 w-4 shrink-0 text-foreground/45" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <Link href={x.href} className="text-sm font-medium hover:text-primary">
                      {x.label}
                    </Link>
                    <span className="block truncate text-xs text-foreground/60">{x.text}</span>
                  </span>
                  <SiteSwitch id={x.id} label={x.label} initial={x.on} locked={noSwitch} />
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: "giftCards",
          icon: Gift,
          label: "Gavekort",
          path: "/gavekort",
          on: Boolean(m.giftCards),
          hidden: hidden("giftCards"),
          toggle: "giftCards",
          text: "Kundene kjøper gavekort og får dem på e-post.",
          checks: [{ label: payment ? "Betaling med kort er satt opp" : "Betaling med kort er ikke satt opp", done: payment, fix: { href: "/admin/betaling", label: "Sett opp" } }, menu("/gavekort"), home("gavekort")],
          open: { href: "/admin/gavekort", label: "Gavekortene" },
          links: [{ href: look("/gavekort"), label: "Se siden", external: true }],
        },
      ],
    },
    {
      title: `${w.Services}, timer og kurs`,
      rows: [
        {
          id: "treatments",
          icon: Sparkles,
          label: w.Services,
          path: "/behandlinger",
          on: Boolean(m.treatments),
          hidden: hidden("treatments"),
          toggle: "treatments",
          locked: m.booking ? `${w.Services} følger med timebestilling. Slå av timebestilling først.` : undefined,
          text: m.treatments ? `${counted(has.treatments, w.service, w.services)} på prislisten.` : `Prislisten med ${w.services}, med beskrivelse, tid og pris.`,
          checks: [{ label: has.treatments ? counted(has.treatments, w.service, w.services) : "Prislisten er tom", done: has.treatments > 0, fix: { href: "/admin/behandlinger", label: `Legg inn ${w.services}` } }, menu("/behandlinger"), home("behandlinger")],
          open: { href: "/admin/behandlinger", label: `Rediger ${w.services}` },
          links: [{ href: look("/behandlinger"), label: "Se siden", external: true }],
        },
        {
          id: "booking",
          icon: CalendarClock,
          label: "Timebestilling",
          path: "/bestill",
          on: Boolean(m.booking),
          hidden: hidden("booking"),
          toggle: "booking",
          text: m.booking ? `Kundene bestiller time hos ${counted(has.staff, w.staff, w.staffPlural)}.` : "Kundene bestiller time på nettsiden.",
          checks: [
            { label: has.staff ? counted(has.staff, w.staff, w.staffPlural) : `Ingen ${w.staffPlural} å bestille hos`, done: has.staff > 0, fix: { href: "/admin/booking/oppsett", label: "Sett opp" } },
            { label: has.services ? `${counted(has.services, w.service, w.services)} å bestille` : `Ingen ${w.services} å bestille`, done: has.services > 0, fix: { href: "/admin/booking/oppsett", label: "Sett opp" } },
            { label: bookButton ? "«Bestill time» øverst på siden" : "Ikke «Bestill time» øverst", done: bookButton, fix: { href: `${EDIT}?panel=header`, label: "Vis knappen" } },
            home("bestill"),
          ],
          open: { href: "/admin/booking/oppsett", label: "Oppsettet" },
          links: [{ href: look("/bestill"), label: "Se siden", external: true }],
        },
        {
          id: "courses",
          icon: GraduationCap,
          label: "Kurs og arrangementer",
          path: "/kurs",
          on: Boolean(m.courses),
          hidden: hidden("courses"),
          toggle: "courses",
          text: m.courses ? `${counted(has.courses, "kurs", "kurs")} publisert.` : "Kurs og kvelder med plasser og påmelding.",
          checks: [{ label: has.courses ? `${counted(has.courses, "kurs", "kurs")} publisert` : "Ingen kurs publisert", done: has.courses > 0, fix: { href: "/admin/kurs/ny", label: "Lag et kurs" } }, menu("/kurs"), home("kurs")],
          open: { href: "/admin/kurs", label: "Kursene" },
          links: [{ href: look("/kurs"), label: "Se siden", external: true }],
        },
      ],
    },
    {
      title: "Kunder og innhold",
      rows: [
        {
          id: "club",
          icon: Sparkles,
          label: "Kundeklubb",
          path: "/kundeklubb",
          on: Boolean(m.club),
          hidden: hidden("club"),
          toggle: "club",
          text: "Kundene blir medlem og tjener bonus når de handler.",
          checks: [menu("/kundeklubb"), home("kundeklubb", "Invitasjon på forsiden"), { label: s.design?.footerMember === false ? "Ikke «Bli medlem» i footeren" : "«Bli medlem» i footeren", done: s.design?.footerMember !== false, fix: { href: `${EDIT}?panel=footer`, label: "Vis i footeren" } }],
          open: { href: "/admin/bonus", label: "Bonusreglene" },
          links: [{ href: look("/kundeklubb"), label: "Se siden", external: true }],
        },
        {
          id: "blog",
          icon: Newspaper,
          label: "Blogg",
          path: "/blogg",
          on: Boolean(m.blog),
          hidden: hidden("blog"),
          toggle: "blog",
          text: m.blog ? `${counted(has.articles, "artikkel", "artikler")} publisert.` : "Artikler som gir flere besøk fra Google.",
          checks: [{ label: has.articles ? `${counted(has.articles, "artikkel", "artikler")} publisert` : "Ingen artikler ennå", done: has.articles > 0, fix: { href: "/admin/blogg/ny", label: "Skriv en" } }, menu("/blogg"), home("blogg", "De nyeste på forsiden")],
          open: { href: "/admin/blogg", label: "Artiklene" },
          links: [{ href: look("/blogg"), label: "Se siden", external: true }],
        },
        {
          id: "newsletter",
          icon: Mail,
          label: "Nyhetsbrev",
          on: Boolean(m.newsletter),
          hidden: hidden("newsletter"),
          toggle: "newsletter",
          text: m.newsletter ? `Påmelding på nettsiden. ${counted(has.recipients, "mottaker", "mottakere")}.` : "Påmelding på nettsiden, og nyhetsbrev på e-post.",
          checks: [home("nyhetsbrev", "Påmelding på forsiden")],
          open: { href: "/admin/nyhetsbrev", label: "Nyhetsbrevene" },
        },
      ],
    },
    {
      title: "Egne sider",
      rows: [
        {
          id: "pages",
          icon: FileText,
          label: "Egne sider",
          on: Boolean(m.pages),
          hidden: hidden("pages"),
          toggle: "pages",
          state: m.pages ? { label: counted(pageCount, "side", "sider") } : undefined,
          text: "Mer enn forsiden og Om oss: lag en side fra en mal, eller bygg den selv.",
          open: m.pages ? { href: "/admin/sider", label: "Alle sidene" } : undefined,
          extraWhenOff: true,
          extra: (
            <div className="space-y-3">
              {m.pages && ownPages.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Sidene dere har laget">
                  {ownPages.map((p) => (
                    <li key={p.id}>
                      <Link href={`${EDIT}?side=${p.slug}`} className="glass-pille inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm hover:text-primary">
                        {p.title} <span className="font-mono text-xs text-muted-foreground">/{p.slug}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{m.pages ? "Lag en ny side" : "Malene, når Egne sider er på"}</p>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {templates.map((t) => {
                  const body = (
                    <>
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        {t.id === "tom" && <Plus className="h-3.5 w-3.5" aria-hidden />}
                        {t.id === "tom" ? "Lag helt selv" : t.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-foreground/60">{t.text}</span>
                    </>
                  );
                  return (
                    <li key={t.id}>
                      {m.pages ? (
                        <Link href={`${EDIT}?ny=1&mal=${t.id}`} className="block h-full rounded-xl border border-foreground/10 bg-white/50 px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-white/80">
                          {body}
                        </Link>
                      ) : (
                        <div className="h-full rounded-xl border border-foreground/10 px-3 py-2.5 opacity-60">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ),
        },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        back={{ href: "/admin/nettside", label: "Nettside" }}
        title="Innstillinger for nettsiden"
        summary="Sidene og funksjonene på nettsiden, hva hver trenger, og det som står på alle sidene."
        actions={
          <>
            <PageAction href={look("/")} external>
              {live ? "Se nettsiden" : "Forhåndsvis"} <ExternalLink className="h-4 w-4" aria-hidden />
            </PageAction>
            <PageAction href={EDIT} primary>
              Åpne redigereren <ArrowRight className="h-4 w-4" aria-hidden />
            </PageAction>
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* The site map */}
        <section aria-labelledby="sidene" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="sidene" className="text-lg">
              Sidene på nettsiden
            </h2>
            <p className="text-xs text-muted-foreground">Trykk på en side for å se hva den trenger. Ingenting slettes når noe slås av.</p>
          </div>
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.title}>
                <h3 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{g.title}</h3>
                <ul className="glass-kort divide-y divide-foreground/[0.06] overflow-hidden rounded-[22px]">
                  {g.rows.map((r) => (
                    <SiteMapRow key={r.id} row={r.toggle && r.toggle !== "about" && noSwitch ? { ...r, locked: noSwitch } : r} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Beside it: where the website stands, the business's details, the look and the address */}
        <aside className="space-y-4 lg:sticky lg:top-4" aria-label="Status og innstillinger">
          {/* The details the website uses everywhere, from Bedriften min */}
          <section aria-labelledby="bedriften" className="glass-kort rounded-[22px] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="bedriften" className="text-base">
                Bedriften min
              </h2>
              <Link href="/admin/bedriften" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Endre
              </Link>
            </div>
            <div className="mt-3 flex items-center gap-3">
              {s.brand?.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.brand.logo} alt="Logoen" className="h-10 w-10 shrink-0 rounded-xl border bg-white object-contain p-1" />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-xs text-muted-foreground" title="Ingen logo ennå">
                  Logo
                </span>
              )}
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{tenant.name}</p>
                <p className="truncate text-muted-foreground">{s.phone || "Mangler telefon"}</p>
              </div>
            </div>
            <p className={cn("mt-2 text-sm", s.address ? "text-foreground/75" : "text-warn")}>{s.address || "Mangler adresse"}</p>
            <p className="mt-2 text-xs text-muted-foreground">Brukes øverst, på Kontakt og i footeren, i e-postene og på kvitteringene.</p>
          </section>

          {/* What is on every page: the look, the menu and the footer */}
          <section aria-labelledby="pa-alle" className="glass-kort rounded-[22px] p-2">
            <h2 id="pa-alle" className="px-3 pt-3 pb-1 text-base">
              På alle sidene
            </h2>
            <ul>
              {[
                { href: `${EDIT}#utseende`, icon: Palette, label: "Stil", text: "Farge, skrift, knapper og kort" },
                { href: `${EDIT}?panel=header`, icon: Menu, label: "Menyen", text: `${counted(nav.length, "lenke", "lenker")} øverst` },
                { href: `${EDIT}?panel=footer`, icon: PanelBottom, label: "Footeren", text: "Snarveier, sosiale medier og betaling" },
              ].map((x) => (
                <li key={x.label}>
                  <Link href={x.href} className="flex items-center gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-white/70">
                    <x.icon className="h-4 w-4 shrink-0 text-foreground/55" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{x.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{x.text}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foreground/35" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="adresse" className="glass-kort rounded-[22px] p-5">
            <h2 id="adresse" className="flex items-center gap-2 text-base">
              <Globe2 className="h-4 w-4 text-foreground/55" aria-hidden /> Adressen
            </h2>
            <p className="mt-1 break-all font-mono text-sm">{host}</p>
            <p className="mt-1 text-xs text-muted-foreground">Eget domene? Ta kontakt med Tuli, så kobler vi det til.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

/**
 * A page in the site map: its name and address, how it stands, a switch, and a dot when something is
 * missing. It opens (a <details>) to show the checks with the links that fix them, and its links.
 */
function SiteMapRow({ row: r }: { row: PageRow }) {
  const todo = r.on ? (r.checks ?? []).filter((x) => !x.done).length : 0;
  const chip = !r.on ? { label: "Av", tone: "bg-secondary text-muted-foreground" } : r.hidden ? { label: "Skjult for kundene", tone: "bg-warn-soft text-warn" } : r.state ? { label: r.state.label, tone: r.state.warn ? "bg-warn-soft text-warn" : "bg-accent text-accent-foreground" } : { label: "På", tone: "bg-accent text-accent-foreground" };
  return (
    <li>
      <details className="group/rad">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-white/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", r.on ? "bg-accent text-accent-foreground" : "bg-secondary text-foreground/40")} aria-hidden>
            <r.icon className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className={cn("font-medium", !r.on && "text-foreground/60")}>{r.label}</span>
              {r.path && <span className="font-mono text-xs text-muted-foreground">{r.path}</span>}
            </span>
            <span className="block truncate text-sm text-foreground/60">{r.text}</span>
          </span>
          {todo > 0 && (
            <span className="hidden shrink-0 items-center gap-1 text-xs text-warn sm:inline-flex" title={`${todo} ${todo === 1 ? "ting mangler" : "ting mangler"}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />
              {todo} mangler
            </span>
          )}
          <span className={cn("shrink-0 rounded-full px-2 py-px text-[11px] font-medium", chip.tone)}>{chip.label}</span>
          {r.toggle && <SiteSwitch id={r.toggle} label={r.label} initial={r.on} locked={r.locked} />}
          <ChevronDown className="h-4 w-4 shrink-0 text-foreground/40 transition-transform duration-200 group-open/rad:rotate-180" aria-hidden />
        </summary>

        <div className="space-y-3 px-4 pb-4 pl-16">
          {r.on ? (
            <>
              {r.checks && r.checks.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {r.checks.map((x) => (
                    <li key={x.label} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {x.done ? <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden /> : <span className="mx-[3px] h-2 w-2 shrink-0 rounded-full border border-foreground/30" aria-hidden />}
                      <span className={x.done ? "" : "text-foreground/65"}>{x.label}</span>
                      {!x.done && x.fix && (
                        <Link href={x.fix.href} className="font-medium text-primary underline-offset-4 hover:underline">
                          {x.fix.label} →
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {r.extra}
              {(r.open || r.links?.length) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {r.open && (
                    <Link href={r.open.href} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground">
                      {r.open.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  )}
                  {r.links?.map((l) =>
                    l.external ? (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
                        {l.label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      </a>
                    ) : (
                      <Link key={l.href} href={l.href} className="text-sm text-foreground/65 hover:text-foreground">
                        {l.label} →
                      </Link>
                    )
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {r.extraWhenOff && r.extra}
              <p className="text-sm text-muted-foreground">{r.locked ?? (r.toggle ? "Slå på med bryteren for å ha den på nettsiden." : "")}</p>
            </>
          )}
        </div>
      </details>
    </li>
  );
}

