import Link from "@/components/admin/Link";
import { ArrowRight, BookOpen, CalendarDays, Check, ExternalLink, Gift, GraduationCap, LayoutGrid, Megaphone, ShoppingBag, Sparkles } from "lucide-react";
import { PageAction } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import { getTenant } from "@/lib/tenant/context";
import type { Industry } from "@/lib/tenant/industry";
import type { TenantModules } from "@/lib/tenant/types";
import { wordsFor } from "@/lib/tenant/words";
import { cn } from "@/lib/utils";
import { FUNCTIONS, namedFn, Tile, type SelfServe } from "./functions-meta";
import { GUIDE_INDUSTRIES, GUIDES, guideForBusiness, tuliUrl, type CatalogGuide } from "./guide-catalog";

export const metadata = { title: "Oversikt" };
export const dynamic = "force-dynamic";

/** What a business wants to get done, and the functions and guide for it; the colour is its first function's */
const GOALS: { id: string; title: string; text: string; icon: typeof Gift; modules: SelfServe[]; guide: (industry?: Industry, own?: CatalogGuide) => string }[] = [
  { id: "timer", title: "Ta imot timebestillinger", text: "Kundene bestiller selv, når det passer dem.", icon: CalendarDays, modules: ["booking", "treatments"], guide: (i, own) => (own?.modules.includes("booking") ? own.slug : i === "klinikk" ? "kom-i-gang-klinikk" : "kom-i-gang-frisor-og-salong") },
  { id: "nett", title: "Selge varer på nett", text: "En nettbutikk med frakt og betaling med kort.", icon: ShoppingBag, modules: ["shop"], guide: (i) => (i === "butikk" ? "kom-i-gang-butikk-med-lokale" : "kom-i-gang-nettbutikk") },
  { id: "gavekort", title: "Selge gavekort", text: "Salg før kunden har vært hos dere.", icon: Gift, modules: ["giftCards"], guide: () => "selg-gavekort-pa-nett" },
  { id: "kurs", title: "Fylle opp kurs", text: "Plasser, påmelding og venteliste.", icon: GraduationCap, modules: ["courses"], guide: () => "kom-i-gang-kurs-og-arrangementer" },
  { id: "faste", title: "Få kundene tilbake", text: "Kundeklubb med bonus, og nyhetsbrev.", icon: Sparkles, modules: ["club", "newsletter"], guide: () => "faste-kunder-med-kundeklubb-og-nyhetsbrev" },
  { id: "tilbud", title: "Lage tilbud", text: "Kampanjer i en periode, og rabattkoder.", icon: Megaphone, modules: ["campaigns", "discountCodes"], guide: () => "kampanjer-og-rabattkoder" },
];

const guideHref = (slug: string) => `/admin/funksjoner/guide/${slug}`;
/** «Kom i gang: frisør og salong» → «Frisør og salong» */
const trade = (title: string) => title.replace("Kom i gang: ", "").replace(/^./, (c) => c.toUpperCase());

/**
 * Admin → Oversikt (Ryan 2026-11-29): the front page of the functions, for someone who is not sure what
 * they need. At the top the guide for their trade (or the trades to choose from), then what they want to
 * get done, and the guides for every trade, with pictures of the trades as on tuli.no. The functions
 * themselves, each on or off, are under Alle funksjoner (alle/page.tsx), and a guide opens with its steps
 * (guide/[slug]/page.tsx).
 */
export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ bransje?: string }> }) {
  await requireAdminPage();
  const tenant = await getTenant();
  if (!hasSelfServeAdmin(tenant)) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl md:text-4xl">Oversikt</h1>
        <p className="mt-3 text-foreground/70">Funksjonene for {tenant.name} er satt opp av Tuli. Ta kontakt med Tuli for å endre dem.</p>
      </div>
    );
  }
  const { bransje } = await searchParams;
  const m = tenant.modules;
  const industry = tenant.settings.industry;
  const services = wordsFor(tenant.settings).Services;
  // The trade's own guide where its industry's does not fit (a personal trainer, a restaurant), else the industry's
  const own = guideForBusiness(tenant.settings);
  const shown = GUIDES.filter((g) => !bransje || (bransje === "alle-bransjer" ? g.industries.length === 0 : g.industries.includes(bransje as Industry)));

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-[1_1_22rem]">
          <h1 className="text-3xl md:text-[40px] md:leading-[1.05]">Oversikt</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Hva vil dere få til? Velg et mål eller en guide, så viser vi hva som trengs og hvordan dere setter det opp.</p>
        </div>
        <PageAction href="/admin/funksjoner/alle">
          <LayoutGrid className="h-4 w-4" aria-hidden /> Alle funksjoner
        </PageAction>
      </header>

      {own ? <OwnGuide guide={own} modules={m} services={services} /> : <ChooseTrade />}

      {/* What they want to get done */}
      <section aria-labelledby="mal" className="mt-8">
        <h2 id="mal" className="mb-3 text-lg">
          Hva vil dere få til?
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GOALS.map((g) => {
            const on = g.modules.filter((id) => m[id]).length;
            const all = on === g.modules.length;
            const [bg, fg] = FUNCTIONS[g.modules[0]].tone;
            return (
              <li key={g.id}>
                <Link href={guideHref(g.guide(industry, own))} className="glass-kort hjem-kort group relative flex h-full flex-col overflow-hidden rounded-[22px] p-4">
                  {/* A wash of the function's colour in the corner */}
                  <span className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full opacity-60 blur-2xl" style={{ backgroundColor: bg }} aria-hidden />
                  <span className="relative flex items-start justify-between gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]" style={{ backgroundColor: bg, color: fg }} aria-hidden>
                      <g.icon className="h-5 w-5" />
                    </span>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-foreground/35 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
                  </span>
                  <span className="relative mt-3 block font-semibold">{g.title}</span>
                  <span className="relative mt-0.5 block text-sm text-foreground/65">{g.text}</span>
                  <span className={cn("relative mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-medium", all ? "text-ok" : "text-muted-foreground")}>
                    {all ? <Check className="h-3.5 w-3.5" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-foreground/25" aria-hidden />}
                    {all ? "Slått på" : on ? `${on} av ${g.modules.length} er på` : "Ikke på ennå"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* All the guides, by trade */}
      <section aria-labelledby="guider" className="mt-10 scroll-mt-6">
        <div className="mb-4">
          <h2 id="guider" className="flex items-center gap-2 text-lg">
            <BookOpen className="h-4 w-4 text-foreground/55" aria-hidden /> Guider
          </h2>
          <p className="text-sm text-muted-foreground">Steg for steg, for bransjen deres eller for det dere vil få til.</p>
        </div>
        <nav aria-label="Bransje" className="mb-4 flex flex-wrap gap-2">
          {[{ id: "", label: "Alle", image: undefined }, ...GUIDE_INDUSTRIES].map((b) => {
            const chosen = (bransje ?? "") === b.id;
            return (
              <Link
                key={b.id || "alle"}
                href={b.id ? `/admin/funksjoner?bransje=${b.id}#guider` : "/admin/funksjoner#guider"}
                aria-current={chosen ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full py-1 text-sm font-medium transition-colors",
                  b.image ? "pr-3.5 pl-1" : "px-3.5",
                  chosen ? "bg-primary text-primary-foreground" : "glass-pille text-foreground/75 hover:text-foreground"
                )}
              >
                {b.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.image} alt="" className="h-7 w-7 rounded-full object-cover" />
                )}
                {b.label}
              </Link>
            );
          })}
        </nav>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((g) => (
            <GuideCard key={g.slug} guide={g} modules={m} services={services} mine={g.slug === own?.slug} />
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">Bilder: Unsplash</p>
      </section>
    </div>
  );
}

/** Round photos, overlapping a little, with a white edge */
function Photos({ images, size = 56, className }: { images: string[]; size?: number; className?: string }) {
  return (
    <span className={cn("flex", className)} aria-hidden>
      {images.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" width={size} height={size} className={cn("rounded-full object-cover shadow-[0_6px_16px_-8px_rgb(20_40_30/0.5)] ring-[3px] ring-white", i > 0 && "-ml-3")} style={{ width: size, height: size }} />
      ))}
    </span>
  );
}

/** The guide for the business's own trade, large, with its functions and how far they have come */
function OwnGuide({ guide, modules, services }: { guide: CatalogGuide; modules: TenantModules; services: string }) {
  const on = guide.modules.filter((id) => modules[id]).length;
  return (
    <section aria-labelledby="bransjen" className="glass-kort relative overflow-hidden rounded-[26px] p-5 md:p-7">
      <span className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-[#FFEC9E] opacity-50 blur-3xl" aria-hidden />
      <div className="relative grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">For bransjen deres</p>
          <h2 id="bransjen" className="mt-1 text-2xl md:text-[28px]">
            {guide.title}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-foreground/75">{guide.intro}</p>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Funksjonene i guiden">
            {guide.modules.map((id) => {
              const f = namedFn(id, services);
              return (
                <li key={id} className="glass-pille inline-flex items-center gap-2 rounded-full py-1 pr-3 pl-1">
                  <Tile icon={f.icon} tone={f.tone} dim={!modules[id]} size="sm" />
                  <span className="text-sm">{f.label}</span>
                  {modules[id] ? <Check className="h-3.5 w-3.5 text-ok" aria-label="På" /> : <span className="text-xs text-muted-foreground">Av</span>}
                </li>
              );
            })}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={guideHref(guide.slug)} className="knapp knapp-gul bg-[#FFEC9E] px-5 py-2.5 text-sm font-medium text-[#3d3200]">
              Følg guiden <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <span className="text-sm text-muted-foreground">
              {on} av {guide.modules.length} er på
            </span>
          </div>
        </div>
        <Photos images={guide.images} size={104} className="justify-center md:justify-end" />
      </div>
    </section>
  );
}

/** Without a known trade: the trades to choose a guide from */
function ChooseTrade() {
  return (
    <section aria-labelledby="velg-bransje" className="glass-kort relative overflow-hidden rounded-[26px] p-5 md:p-7">
      <span className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-[#FFEC9E] opacity-50 blur-3xl" aria-hidden />
      <div className="relative">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Kom i gang</p>
        <h2 id="velg-bransje" className="mt-1 text-2xl md:text-[28px]">
          Hvilken bransje er dere i?
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm text-foreground/75">Velg bransjen, så får dere guiden med det som passer: hvilke funksjoner dere trenger, og hvordan dere setter dem opp.</p>
        <ul className="mt-5 flex flex-wrap gap-3">
          {GUIDES.filter((g) => g.industries.length).map((g) => (
            <li key={g.slug}>
              <Link href={guideHref(g.slug)} className="glass-pille group inline-flex items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 transition-colors hover:text-primary">
                <Photos images={g.images.slice(0, 2)} size={40} />
                <span className="text-sm font-medium">{trade(g.title)}</span>
                <ArrowRight className="h-3.5 w-3.5 text-foreground/35 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function GuideCard({ guide, modules, services, mine }: { guide: CatalogGuide; modules: TenantModules; services: string; mine: boolean }) {
  const on = guide.modules.filter((id) => modules[id]).length;
  const tuli = tuliUrl(guide.slug);
  const who = guide.industries.length ? GUIDE_INDUSTRIES.filter((b) => guide.industries.includes(b.id as Industry)).map((b) => b.label).join(", ") : "For alle";
  return (
    <li className="glass-kort hjem-kort group relative flex h-full flex-col rounded-[22px] p-4">
      <div className="flex items-start justify-between gap-3">
        <Photos images={guide.images} size={52} />
        {mine && <span className="rounded-full bg-[#FFEC9E] px-2 py-px text-[11px] font-medium text-[#3d3200]">Deres bransje</span>}
      </div>
      <p className="mt-3 text-xs font-medium text-muted-foreground">{who}</p>
      {/* The whole card opens the guide (the link's area covers it); tuli.no is its own link above it */}
      <Link href={guideHref(guide.slug)} className="mt-0.5 font-semibold after:absolute after:inset-0 after:rounded-[22px] group-hover:text-primary">
        {guide.title}
      </Link>
      <p className="mt-0.5 text-sm text-foreground/65">{guide.short}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="flex -space-x-1.5" aria-label={`Bruker ${guide.modules.map((id) => namedFn(id, services).label).join(", ")}`}>
          {guide.modules.map((id) => {
            const f = namedFn(id, services);
            return (
              <span key={id} title={f.label} className="rounded-[12px] ring-2 ring-white/90">
                <Tile icon={f.icon} tone={f.tone} dim={!modules[id]} size="sm" />
              </span>
            );
          })}
        </span>
        <span className="text-xs text-muted-foreground">
          {on} av {guide.modules.length} på
        </span>
      </div>
      {tuli && (
        <a href={tuli} target="_blank" rel="noopener" className="relative z-10 mt-2 inline-flex w-fit items-center gap-1 text-xs text-foreground/60 hover:text-foreground">
          Også på tuli.no <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      )}
    </li>
  );
}
