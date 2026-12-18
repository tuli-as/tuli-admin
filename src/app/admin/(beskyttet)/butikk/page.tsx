import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import Link from "@/components/admin/Link";
import { redirect } from "next/navigation";
import { and, count, eq, gt, isNull, lte, or, sum } from "drizzle-orm";
import { ArrowRight, Check, ExternalLink, Gift, Package, Percent, Plus, Receipt, TrendingDown, TrendingUp, Truck } from "lucide-react";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import ProgressRing from "@/components/admin/ProgressRing";
import SalesBars from "@/components/admin/SalesBars";
import { getDb, schema } from "@/db";
import { isTuliAdmin, requireAdminPage } from "@/lib/auth/admin";
import { dashboardGiftCards, dashboardOrders } from "@/lib/admin/dashboard";
import { getTenant } from "@/lib/tenant/context";
import { isStripeConfigured } from "@/lib/stripe/config";
import { isVippsConfigured } from "@/lib/vipps";
import { pluginSalesCards, pluginSalesNames, type SalesCard } from "@/plugins/server";
import { hasProfraktKey, shippingProduct } from "@/plugins/shop/api/shipping";
import { cn, formatPrice } from "@/lib/utils";
import { LatestSales, salesFigures, TopProducts } from "../DashboardStats";
import { FUNCTIONS } from "../funksjoner/functions-meta";
import { progress, readyItems } from "../funksjoner/readiness";
import { readiness } from "../funksjoner/readiness-data";

export const metadata = { title: "Salg" };
export const dynamic = "force-dynamic";

const number = new Intl.NumberFormat("nb-NO");
const kr = (ore: number) => formatPrice(Math.round(ore / 100));

/**
 * Admin → Salg («Butikk» until 2026-11-28; redesigned 2026-11-29 as Hjem and Nettside). At the top the sales
 * of the last 30 days, with the trend and the sales per day, and beside them what needs someone now, or what
 * the online shop still needs before the customers can buy (readiness.ts). Then one card per part (Produkter,
 * Ordrer, Frakt, Rabattkoder, Gavekort, and those of the other functions that sell, `salesPage` in their
 * server.ts), each with a quick action, and the latest sales and the most viewed products. Only what is on is
 * shown: nothing is offered here. Only real numbers.
 */
export default async function ShopPage() {
  const tuli = isTuliAdmin(await requireAdminPage());
  const tenant = await getTenant();
  const m = tenant.modules;
  const otherNames = pluginSalesNames(m);
  if (!m.shop && !m.giftCards && !otherNames.length) redirect("/admin");
  const db = getDb();
  const o = schema.orders;
  const p = schema.products;
  const d = schema.discountCodes;
  const g = schema.giftCards;
  const now = new Date();
  const selfServe = hasSelfServeAdmin(tenant);

  const [[toSend], [products], [soldOut], [codes], [cards], payment, shipping, otherCards, orders, sold] = await Promise.all([
    m.shop ? db.select({ n: count() }).from(o).where(eq(o.status, "paid")) : Promise.resolve([{ n: 0 }]),
    m.shop ? db.select({ n: count() }).from(p).where(eq(p.published, true)) : Promise.resolve([{ n: 0 }]),
    // Sold out as the product list counts it: tracked stock at 0, or untracked and marked out of stock
    m.shop ? db.select({ n: count() }).from(p).where(and(eq(p.published, true), or(lte(p.stock, 0), and(isNull(p.stock), eq(p.inStock, false))))) : Promise.resolve([{ n: 0 }]),
    m.discountCodes ? db.select({ n: count() }).from(d).where(and(eq(d.active, true), or(isNull(d.endsAt), gt(d.endsAt, now)))) : Promise.resolve([{ n: 0 }]),
    m.giftCards
      ? db.select({ n: count(), ore: sum(g.balanceOre) }).from(g).where(and(eq(g.status, "active"), gt(g.balanceOre, 0), or(isNull(g.expiresAt), gt(g.expiresAt, now))))
      : Promise.resolve([{ n: 0, ore: null }]),
    m.shop ? Promise.all([isStripeConfigured(), isVippsConfigured()]).then(([stripe, vipps]) => stripe || vipps) : Promise.resolve(true),
    m.shop ? Promise.all([hasProfraktKey(), shippingProduct()]).then(([key, product]) => key && Boolean(product)) : Promise.resolve(true),
    pluginSalesCards(m),
    m.shop ? dashboardOrders() : Promise.resolve([]),
    m.giftCards ? dashboardGiftCards() : Promise.resolve([]),
  ]);
  // The same sales as Hjem and Statistikk: what the customers paid, with shipping, and gift cards sold online
  const sales = salesFigures(orders, sold);
  const shopReady = m.shop && selfServe ? readyItems("shop", await readiness(tenant, payment), m) : null;
  const ready = shopReady ? progress(shopReady) : null;

  // What needs someone now
  const now_ = [
    toSend.n > 0 && { href: "/admin/ordrer?status=sending", text: `${number.format(toSend.n)} ${toSend.n === 1 ? "ordre venter" : "ordrer venter"} på å bli sendt`, action: "Send" },
    soldOut.n > 0 && { href: "/admin/produkter?status=utsolgt", text: `${number.format(soldOut.n)} ${soldOut.n === 1 ? "produkt er" : "produkter er"} utsolgt`, action: "Se" },
    // In the checklist for a business that signed up itself
    !payment && !shopReady && { href: "/admin/betaling", text: "Betaling er ikke satt opp: kundene kan ikke betale ennå", action: "Sett opp" },
    tuli && m.shop && !shipping && { href: "/admin/frakt", text: "Fraktetiketter er ikke satt opp ennå", action: "Sett opp" },
  ].filter((x): x is { href: string; text: string; action: string } => Boolean(x));

  const parts: (SalesCard | false | undefined)[] = [
    m.shop && {
      href: "/admin/produkter",
      icon: Package,
      tone: FUNCTIONS.shop.tone,
      title: "Produkter",
      text: "Varene i nettbutikken, med bilder, pris og lager.",
      fact: `${number.format(products.n)} publisert${soldOut.n > 0 ? `, ${number.format(soldOut.n)} utsolgt` : ""}`,
      attention: soldOut.n > 0,
      action: { href: "/admin/produkter/ny", label: "Nytt produkt" },
    },
    m.shop && {
      href: "/admin/ordrer",
      icon: Receipt,
      tone: ["#DCEBFA", "#1B4F8A"],
      title: "Ordrer",
      text: "Det kundene har kjøpt, og det som skal sendes.",
      fact: toSend.n > 0 ? `${number.format(toSend.n)} til sending` : "Ingen venter på å bli sendt",
      attention: toSend.n > 0,
      action: toSend.n > 0 ? { href: "/admin/ordrer?status=sending", label: "Til sending" } : undefined,
    },
    m.shop &&
      selfServe && {
        href: "/admin/frakt",
        icon: Truck,
        tone: ["#FCEBD9", "#8A4B12"],
        title: "Frakt",
        text: "Hva kundene betaler for frakt, gratis frakt over et beløp, og henting.",
        fact: tenant.settings.shipping?.setAt ? "Fraktprisen er satt" : "Ikke satt ennå",
        attention: !tenant.settings.shipping?.setAt,
      },
    m.discountCodes && {
      href: "/admin/rabattkoder",
      icon: Percent,
      tone: FUNCTIONS.discountCodes.tone,
      title: "Rabattkoder",
      text: "Koder kundene skriver inn i handlekurven.",
      fact: codes.n > 0 ? `${number.format(codes.n)} ${codes.n === 1 ? "kode er" : "koder er"} i bruk` : "Ingen koder i bruk",
      action: { href: "/admin/rabattkoder/ny", label: "Ny kode" },
    },
    m.giftCards && {
      href: "/admin/gavekort",
      icon: Gift,
      tone: FUNCTIONS.giftCards.tone,
      title: "Gavekort",
      text: "Gavekort som er solgt, og det som er igjen på dem.",
      fact: cards.n > 0 ? `${number.format(cards.n)} med saldo, ${kr(Number(cards.ore ?? 0))} igjen` : "Ingen med saldo",
    },
    ...otherCards,
  ];
  const shown = parts.filter((x): x is SalesCard => Boolean(x));
  // Only what the business has on (simulering 2026-11-29: a restaurant with gift cards only read of goods and shipping)
  const named = [...(m.shop ? ["varene", "ordrene", "frakten"] : []), m.discountCodes && "rabattkodene", m.giftCards && "gavekortene", ...otherNames].filter((x): x is string => Boolean(x));
  const summary =
    named.length === 1 && m.giftCards
      ? "Gavekortene dere har solgt, og det som er igjen på dem."
      : `${named.length > 1 ? `${named.slice(0, -1).join(", ")} og ${named.at(-1)}` : named[0]}, på ett sted.`.replace(/^./, (c) => c.toUpperCase());
  const trend = sales.trend;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Salg"
        summary={summary}
        actions={
          m.shop ? (
            <>
              <PageAction href="/produkter" external>
                Se nettbutikken <ExternalLink className="h-4 w-4" aria-hidden />
              </PageAction>
              <PageAction href="/admin/produkter/ny" primary>
                <Plus className="h-4 w-4" aria-hidden /> Nytt produkt
              </PageAction>
            </>
          ) : undefined
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* The sales of the last 30 days */}
        <section aria-labelledby="salget" className="glass-kort rounded-[22px] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="salget" className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">
                Salg siste 30 dager
              </h2>
              <p className="stat-number mt-1 text-4xl leading-none">{kr(sales.total)}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {[m.shop && `${number.format(sales.orders)} ${sales.orders === 1 ? "ordre" : "ordrer"}`, m.giftCards && `${number.format(sales.cards)} gavekort`].filter(Boolean).join(" · ")}
              </p>
            </div>
            {trend !== null && (
              <span
                className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", trend >= 0 ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn")}
                title="Sammenlignet med de 30 dagene før"
              >
                {trend >= 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
                {trend >= 0 ? "+" : ""}
                {Math.round(trend)} % fra forrige 30 dager
              </span>
            )}
          </div>
          <SalesBars title="Salg per dag, siste 30 dager" days={sales.days.map((x) => ({ date: x.date, ore: x.goods + x.gift }))} />
          <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Varer etter rabatt, pluss frakt, og gavekort solgt på nett. Kansellerte ordrer er ikke med.</span>
            <Link href="/admin/statistikk" className="font-medium text-primary underline-offset-4 hover:underline">
              Mer i Statistikk →
            </Link>
          </p>
        </section>

        {/* What needs someone now, and what the online shop still needs */}
        <div className="flex flex-col gap-4">
          {now_.length > 0 && (
            <section aria-labelledby="venter" className="glass-kort rounded-[22px] p-5">
              <h2 id="venter" className="flex items-center gap-2 text-base">
                <span className="h-2 w-2 rounded-full bg-warn" aria-hidden /> Venter på dere
              </h2>
              <ul className="mt-3 space-y-1.5">
                {now_.map((x) => (
                  <li key={x.href}>
                    <Link href={x.href} className="flex items-center justify-between gap-3 rounded-xl bg-[#fdebd6]/55 px-3 py-2 text-sm transition-colors hover:bg-[#fdebd6]">
                      <span>{x.text}</span>
                      <span className="shrink-0 text-xs font-medium text-[#8a4210]">{x.action} →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {shopReady && ready && !ready.ready && (
            <section aria-labelledby="klar" className="glass-kort rounded-[22px] p-5">
              <div className="flex items-center gap-3">
                <ProgressRing done={ready.done} of={ready.of} label="Det nettbutikken trenger" id="fremdrift-salg" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">{ready.done} av {ready.of} klart</p>
                  <h2 id="klar" className="text-lg">Før kundene kan handle</h2>
                </div>
              </div>
              <ul className="mt-3 space-y-1">
                {shopReady.map((x) => (
                  <li key={x.label}>
                    <Link href={x.href} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-white/70">
                      {x.done ? <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Klart" /> : <span className={cn("mx-1 h-2 w-2 shrink-0 rounded-full border", x.optional ? "border-foreground/30" : "border-[#d9731f]")} aria-label={x.optional ? "Valgfritt" : "Ikke klart"} />}
                      <span className={cn("flex-1", x.done && "text-foreground/60")}>{x.label}</span>
                      {!x.done && <span className="text-xs font-medium text-primary">Gjør det →</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {now_.length === 0 && !(shopReady && ready && !ready.ready) && (
            <section className="glass-kort flex flex-1 flex-col justify-center rounded-[22px] p-5">
              <p className="flex items-center gap-2 text-sm font-medium text-ok">
                <Check className="h-4 w-4" aria-hidden /> Alt er i rute
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Ingen ordrer venter på å bli sendt{m.shop ? ", og ingen varer er utsolgt" : ""}.</p>
            </section>
          )}
        </div>
      </div>

      {/* What is sold: one card per part, with a quick action */}
      <section aria-labelledby="deler" className="mt-8">
        <h2 id="deler" className="mb-3 text-lg">
          Det dere selger
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((x) => (
            <li key={x.href} className="glass-kort hjem-kort group relative flex h-full flex-col overflow-hidden rounded-[22px] p-4">
              <span className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-50 blur-2xl" style={{ backgroundColor: x.tone[0] }} aria-hidden />
              <div className="relative flex items-start justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]" style={{ backgroundColor: x.tone[0], color: x.tone[1] }} aria-hidden>
                  <x.icon className="h-5 w-5" />
                </span>
                <ArrowRight className="mt-1 h-4 w-4 text-foreground/35 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
              </div>
              {/* The card opens its page; the quick action is its own link above it */}
              <Link href={x.href} className="relative mt-3 font-semibold after:absolute after:inset-[-100vmax] after:content-[''] group-hover:text-primary">
                {x.title}
              </Link>
              <p className="mt-0.5 text-sm text-foreground/65">{x.text}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", x.attention ? "text-warn" : "text-muted-foreground")}>
                  <span className={cn("h-1.5 w-1.5 rounded-full", x.attention ? "bg-warn" : "bg-foreground/25")} aria-hidden />
                  {x.fact}
                </span>
                {x.action && (
                  <Link href={x.action.href} className="relative z-10 rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-primary shadow-sm hover:bg-white">
                    {x.action.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* The latest sales, and what is most viewed */}
      {m.shop && (
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <LatestSales orders={orders} giftCards={sold} />
          <TopProducts />
        </div>
      )}
    </div>
  );
}
