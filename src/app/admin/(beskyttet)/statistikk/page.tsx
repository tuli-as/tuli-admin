import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import { Suspense } from "react";
import Image from "next/image";
import Link from "@/components/admin/Link";
import { BarChart3, FileSpreadsheet, Info, ShoppingBag } from "lucide-react";
import { Figures, PartCards, type OverviewPart } from "@/components/admin/overview";
import { getTenant } from "@/lib/tenant/context";
import { ownVisits } from "@/lib/admin/visits";
import { dashboardGiftCards, dashboardOrders } from "@/lib/admin/dashboard";
import { salesFigures } from "../DashboardStats";
import { requireAdminPage } from "@/lib/auth/admin";
import { productStats, STATS_PERIODS, type ProductStatsRow, type StatsDays } from "@/plugins/shop/api/admin-product-stats";
import { cn, formatPrice } from "@/lib/utils";
import { FilterTabs, PageHeader, StatGroup } from "@/components/admin/page-kit";
import { SectionSkeleton } from "./GoogleSections";
import OwnVisits from "./OwnVisits";

export const metadata = { title: "Statistikk" };
export const dynamic = "force-dynamic";

const kr = (ore: number) => formatPrice(ore / 100);
const number = new Intl.NumberFormat("nb-NO");
const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });
const percent = (part: number, whole: number) => (whole > 0 ? `${number.format(Math.round((part / whole) * 1000) / 10)} %` : "–");

const SORTS = {
  visninger: { label: "Visninger", value: (r: ProductStatsRow) => r.views },
  kurv: { label: "Lagt i kurv", value: (r: ProductStatsRow) => r.addsToCart },
  kjopt: { label: "Kjøpt", value: (r: ProductStatsRow) => r.orders },
  omsetning: { label: "Omsetning", value: (r: ProductStatsRow) => r.revenueOre },
} as const;
type Sort = keyof typeof SORTS;

/** A product needs this many views before its rates say anything */
const MIN_VIEWS = 20;

interface Props {
  searchParams: Promise<{ dager?: string; sorter?: string; fane?: string }>;
}

/** The page is split in tabs so each part starts at the top instead of far down */
// Ryan 2026-11-27: «Produktvisninger» (was Nettbutikk), visits from the site's own counting instead of Google
// Analytics, and no Google-søk tab
const TABS = {
  nettbutikk: { label: "Produktvisninger", text: "Hva kundene ser på, legger i handlekurven og kjøper" },
  besok: { label: "Besøk", text: "Hvor mange som besøker nettsiden, og hvor de kommer fra" },
} as const;
type Tab = keyof typeof TABS;

export default async function StatisticsPage({ searchParams }: Props) {
  await requireAdminPage();
  const params = await searchParams;
  // A business that signed up itself gets an overview first, like Nettside and Butikk (Ryan 2026-11-24)
  const tenant = await getTenant();
  const selfServe = hasSelfServeAdmin(tenant);
  if (selfServe && !params.fane) return <StatisticsOverview modules={tenant.modules} />;
  const days = (STATS_PERIODS as readonly number[]).includes(Number(params.dager)) ? (Number(params.dager) as StatsDays) : 30;
  const sort: Sort = params.sorter && params.sorter in SORTS ? (params.sorter as Sort) : "visninger";
  const tab: Tab = params.fane && params.fane in TABS ? (params.fane as Tab) : "nettbutikk";
  const stats = tab === "nettbutikk" ? await productStats(days) : { from: "", rows: [], totals: { views: 0, addsToCart: 0, orders: 0, units: 0, revenueOre: 0 }, countingSince: null };
  const { totals } = stats;
  const rows = [...stats.rows].sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a) || b.views - a.views);

  // Products people look at but rarely buy: worth a better text, picture or price
  const interestNoSale = stats.rows
    .filter((r) => r.views >= MIN_VIEWS)
    .sort((a, b) => a.orders / a.views - b.orders / b.views || b.views - a.views)
    .slice(0, 3);
  // Put in the cart, then left behind: often the price with shipping, or the checkout
  const cartNoSale = stats.rows
    .filter((r) => r.addsToCart >= 5 && r.orders < r.addsToCart / 2)
    .sort((a, b) => b.addsToCart - b.orders - (a.addsToCart - a.orders))
    .slice(0, 3);

  const href = (next: { dager?: number; sorter?: Sort; fane?: Tab }) => {
    const q = new URLSearchParams({ fane: next.fane ?? tab, dager: String(next.dager ?? days), sorter: next.sorter ?? sort });
    return `/admin/statistikk?${q}`;
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        back={selfServe ? { href: "/admin/statistikk", label: "Statistikk" } : undefined}
        title="Statistikk"
        summary={TABS[tab].text}
        className="mb-5"
        actions={
          <FilterTabs
            label="Periode"
            items={STATS_PERIODS.map((d) => ({ href: href({ dager: d }), label: d === 365 ? "12 mnd" : `${d} dager`, active: d === days }))}
          />
        }
      />

      <nav aria-label="Del av statistikken" className="mb-6 flex gap-6 overflow-x-auto border-b text-sm [scrollbar-width:none]">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link
            key={key}
            href={href({ fane: key })}
            aria-current={key === tab ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 pb-2.5 font-medium transition-colors",
              key === tab ? "border-primary text-foreground" : "border-transparent text-foreground/60 hover:text-foreground"
            )}
          >
            {TABS[key].label}
          </Link>
        ))}
      </nav>

      {tab === "nettbutikk" && (
        <>
          <StatGroup
            items={[
              { label: "Produktvisninger", value: number.format(totals.views) },
              { label: "Lagt i handlekurv", value: number.format(totals.addsToCart), note: `${percent(totals.addsToCart, totals.views)} av visningene` },
              { label: "Ordrer", value: number.format(totals.orders), note: `${number.format(totals.units)} varer solgt` },
              { label: "Omsetning varer", value: kr(totals.revenueOre), note: "Inkl. mva., før rabatt" },
            ]}
          />

          {(interestNoSale.length > 0 || cartNoSale.length > 0) && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {interestNoSale.length > 0 && (
                <Insight
                  title="Mye sett, lite kjøpt"
                  text="Folk er interessert, men kjøper sjelden. Se på bildene, teksten og prisen."
                  items={interestNoSale.map((r) => ({ row: r, detail: `${number.format(r.views)} visninger, ${number.format(r.orders)} kjøpt` }))}
                />
              )}
              {cartNoSale.length > 0 && (
                <Insight
                  title="Lagt i kurven, men ikke kjøpt"
                  text="Kunden ville ha den, men fullførte ikke. Ofte er det totalprisen med frakt som stopper dem."
                  items={cartNoSale.map((r) => ({ row: r, detail: `${number.format(r.addsToCart)} i kurven, ${number.format(r.orders)} kjøpt` }))}
                />
              )}
            </div>
          )}

          <section className="glass-kort rounded-[22px] mt-4 overflow-x-auto" aria-labelledby="produkter">
            <h2 id="produkter" className="px-5 pb-3 pt-4 text-[15px]">
              Produkter
            </h2>
            {rows.length === 0 ? (
              <p className="px-5 py-6 text-sm text-foreground/60">Ingen visninger eller salg i perioden ennå.</p>
            ) : (
              <table className="w-full min-w-[46rem] text-sm">
                <thead className="whitespace-nowrap border-y text-[13px] text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-5 py-3 text-left font-medium">
                      Produkt
                    </th>
                    {(Object.keys(SORTS) as Sort[]).map((key) => (
                      <th key={key} scope="col" className="py-3 pl-4 text-right font-medium" aria-sort={key === sort ? "descending" : undefined}>
                        <Link href={href({ sorter: key })} className={cn("hover:text-foreground", key === sort && "font-medium text-foreground")}>
                          {SORTS[key].label}
                          {key === sort && " ↓"}
                        </Link>
                      </th>
                    ))}
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      Kjøper
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.productId} className="border-t">
                      <td className="px-5 py-2.5">
                        <Link href={`/admin/produkter/${r.productId}`} className="group flex min-w-0 items-center gap-3">
                          <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border bg-white">
                            {r.image && <Image src={r.image} alt="" width={40} height={40} className="h-full w-full object-cover" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium underline-offset-2 group-hover:underline">{r.name}</span>
                            {!r.published && <span className="text-xs text-foreground/60">Skjult i butikken</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{number.format(r.views)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{number.format(r.addsToCart)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">
                        {number.format(r.orders)}
                        {r.units > r.orders && <span className="block text-xs text-foreground/60">{number.format(r.units)} stk</span>}
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{r.revenueOre ? kr(r.revenueOre) : "–"}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-foreground/75">
                        {r.views >= MIN_VIEWS ? percent(Math.min(r.orders, r.views), r.views) : "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <p className="mt-4 flex gap-2 text-xs text-foreground/60">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Tellingen er anonym og gjelder alle besøkende, også de som avslår informasjonskapsler: nettsiden teller bare at et produkt ble
              vist eller lagt i handlekurven, ikke hvem som gjorde det. «Kjøper» er andelen visninger som ble til en ordre, og vises fra{" "}
              {MIN_VIEWS} visninger. Kansellerte ordrer er ikke med.
              {stats.countingSince
                ? ` Visningene telles fra ${dateFormat.format(new Date(`${stats.countingSince}T12:00:00Z`))}; salg før det er med, men uten visninger.`
                : " Visningene telles fra nå av."}{" "}
              Besøk på alle sidene, og hvor de kom fra, står under «Besøk».
            </span>
          </p>

        </>
      )}

      {tab === "besok" && (
        <Suspense key={`besok-${days}`} fallback={<SectionSkeleton />}>
          <OwnVisits days={days} />
        </Suspense>
      )}
    </div>
  );
}


function Insight({ title, text, items }: { title: string; text: string; items: { row: ProductStatsRow; detail: string }[] }) {
  return (
    <section className="glass-kort rounded-[22px] p-5 text-sm">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 text-foreground/70">{text}</p>
      <ul className="mt-3 space-y-1.5">
        {items.map(({ row, detail }) => (
          <li key={row.productId} className="flex justify-between gap-3">
            <Link href={`/admin/produkter/${row.productId}`} className="truncate underline-offset-2 hover:underline">
              {row.name}
            </Link>
            <span className="shrink-0 tabular-nums text-foreground/60">{detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Statistikk's overview (Ryan 2026-11-24): the shop's numbers the last 30 days, and a card per part
 * (Produktvisninger, Besøk, MVA-rapport) with what it shows.
 */
async function StatisticsOverview({ modules: m }: { modules: Awaited<ReturnType<typeof getTenant>>["modules"] }) {
  const [stats, visits, orders, cards] = await Promise.all([m.shop ? productStats(30) : null, ownVisits(30), dashboardOrders(), dashboardGiftCards()]);
  // The same sales as Oversikt (Ryan 2026-11-27): what the customers paid, with shipping and gift cards
  const sales = salesFigures(orders, cards);
  const tab = (fane: Tab) => `/admin/statistikk?fane=${fane}&dager=30`;
  const parts: (OverviewPart | false | null | undefined)[] = [
    m.shop &&
      stats && {
        href: tab("nettbutikk"),
        icon: ShoppingBag,
        title: "Produktvisninger",
        text: TABS.nettbutikk.text + ".",
        fact: `${number.format(stats.totals.views)} produktvisninger siste 30 dager`,
      },
    {
      href: tab("besok"),
      icon: BarChart3,
      title: "Besøk",
      text: TABS.besok.text + ".",
      fact: `${number.format(visits.totals.visits)} besøk siste 30 dager`,
    },
    m.vatReport && {
      href: "/admin/rapport",
      icon: FileSpreadsheet,
      title: "MVA-rapport",
      text: "Salget og mva. per periode, som CSV til regnskapet.",
      fact: "Velg periode og last ned",
    },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Statistikk" summary="Salget og besøkene, på ett sted." />
      <div className="space-y-8">
        {stats && (
          <Figures
            label="Nettbutikken siste 30 dager"
            items={[
              { label: "Besøk, siste 30 dager", value: number.format(visits.totals.visits) },
              { label: "Produktvisninger, siste 30 dager", value: number.format(stats.totals.views) },
              { label: "Ordrer, siste 30 dager", value: number.format(sales.orders) },
              { label: "Salg, siste 30 dager", value: kr(sales.total) },
            ]}
            note={`Salg inkl. mva. og frakt, som på Oversikt.${[sales.shipping && `frakt ${kr(sales.shipping)}`, sales.gift && `gavekort ${kr(sales.gift)}`].filter(Boolean).length ? ` Herav ${[sales.shipping && `frakt ${kr(sales.shipping)}`, sales.gift && `gavekort ${kr(sales.gift)}`].filter(Boolean).join(" og ")}.` : ""}`}
          />
        )}
        <PartCards id="deler" title="Statistikken" parts={parts.filter((x): x is OverviewPart => Boolean(x))} />
      </div>
    </div>
  );
}
