import Link from "@/components/admin/Link";
import { ArrowUpRight, Package, ShoppingBag, TrendingUp, UserPlus, type LucideIcon } from "lucide-react";
import { monthSales, type DashboardOrder, type SoldGiftCard } from "@/lib/admin/dashboard";
import { productStats } from "@/plugins/shop/api/admin-product-stats";
import OrderStatus from "@/components/admin/OrderStatus";
import { StatusBadge } from "@/components/admin/page-kit";
import { cn, formatPrice } from "@/lib/utils";

// Admin → Hjem: sales, visitors and new customers the last 30 days, sales per day, the latest
// orders and the most viewed products. More in Statistikk. Every card opens its own page (Ryan 2026-11-28).

const DAYS = 30;
const number = new Intl.NumberFormat("nb-NO");
const kr = (ore: number) => formatPrice(Math.round(ore / 100));
const when = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const osloDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(d);

/** What a paid order sold for: goods after discounts, plus shipping (gift cards are payment) */
const saleOf = (o: DashboardOrder) => o.subtotalOre - o.discountOre + o.shippingOre;

/** One sale on the dashboard: a shop order or a gift card */
type Sale = { kind: "order"; ore: number; at: Date; order: DashboardOrder } | { kind: "gift"; ore: number; at: Date; card: SoldGiftCard };

function salesOf(orders: DashboardOrder[], giftCards: SoldGiftCard[]): Sale[] {
  return [
    ...orders.filter((o) => o.paidAt && !o.cancelledAt).map((o): Sale => ({ kind: "order", ore: saleOf(o), at: o.paidAt!, order: o })),
    ...giftCards.map((c): Sale => ({ kind: "gift", ore: c.amountOre, at: c.paidAt, card: c })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** The colours of the small icon on each card */
const TINTS = {
  green: "bg-accent text-accent-foreground",
  blue: "bg-[#e3eefb] text-[#2f62a3]",
  orange: "bg-[#fdebd6] text-[#b0621a]",
  yellow: "bg-[#FFEC9E] text-[#5c4a00]",
} as const;

/** Sales the last 30 days, the 30 before (for the trend), and per day, goods and gift cards apart (also Statistikk) */
export function salesFigures(orders: DashboardOrder[], giftCards: SoldGiftCard[]) {
  const now = Date.now();
  const dayMs = 86_400_000;
  const all = salesOf(orders, giftCards);
  const between = (from: number, to: number) => all.filter((x) => x.at.getTime() >= from && x.at.getTime() < to);
  const current = between(now - DAYS * dayMs, now + dayMs);
  const previous = between(now - 2 * DAYS * dayMs, now - DAYS * dayMs);
  const sum = (list: Sale[], kind?: Sale["kind"]) => list.filter((x) => !kind || x.kind === kind).reduce((a, x) => a + x.ore, 0);
  const total = sum(current);
  const before = sum(previous);

  const byDay = new Map<string, { goods: number; gift: number }>();
  for (const x of current) {
    const day = byDay.get(osloDay(x.at)) ?? { goods: 0, gift: 0 };
    if (x.kind === "gift") day.gift += x.ore;
    else day.goods += x.ore;
    byDay.set(osloDay(x.at), day);
  }
  const days = Array.from({ length: DAYS }, (_, i) => {
    const date = osloDay(new Date(now - (DAYS - 1 - i) * dayMs));
    return { date, ...(byDay.get(date) ?? { goods: 0, gift: 0 }) };
  });
  return {
    total,
    // The shipping in the orders, so a page can say how much of the sales it is (Statistikk, Ryan 2026-11-27)
    shipping: current.reduce((a, x) => a + (x.kind === "order" ? x.order.shippingOre : 0), 0),
    goods: sum(current, "order"),
    gift: sum(current, "gift"),
    trend: before > 0 ? ((total - before) / before) * 100 : null,
    orders: current.filter((x) => x.kind === "order").length,
    cards: current.filter((x) => x.kind === "gift").length,
    days,
    max: Math.max(1, ...days.map((d) => d.goods + d.gift)),
  };
}

/** One number in the row at the top of Hjem: a slim glass card of its own that opens its page */
export function Kpi({ label, value, note, href, icon: Icon, tint }: { label: string; value: string; note?: React.ReactNode; href: string; icon: LucideIcon; tint: keyof typeof TINTS }) {
  return (
    <Link href={href} className="hjem-kort glass-kort group flex min-w-0 items-center gap-3 rounded-[20px] px-4 py-3.5">
      <span className={cn("hidden h-10 w-10 shrink-0 place-items-center rounded-xl sm:grid shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]", TINTS[tint])} aria-hidden>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-muted-foreground">{label}</span>
        <span className="block stat-number text-2xl leading-tight">{value}</span>
        {note && <span className="block truncate text-xs text-muted-foreground">{note}</span>}
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0 self-start text-foreground/25 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground/60" aria-hidden />
    </Link>
  );
}

const monthLong = new Intl.DateTimeFormat("nb-NO", { month: "long", timeZone: "UTC" });

/** The sales of the month the calendar shows (Ryan 2026-11-28): it follows the arrows in the calendar */
export async function MonthSalesKpi({ month, thisMonth }: { month: string; thisMonth: boolean }) {
  const { total, previous } = await monthSales(month);
  const trend = previous > 0 ? ((total - previous) / previous) * 100 : null;
  const name = monthLong.format(new Date(`${month}-15T12:00:00Z`));
  return (
    <Kpi
      href="/admin/statistikk"
      icon={TrendingUp}
      tint="green"
      label={`Salg i ${name}`}
      value={kr(total)}
      note={
        trend !== null ? (
          <>
            <span className={cn("font-medium", trend >= 0 ? "text-ok" : "text-danger")}>
              {trend >= 0 ? "↑" : "↓"} {number.format(Math.abs(Math.round(trend)))} %
            </span>{" "}
            mot måneden før
          </>
        ) : thisMonth ? (
          "Så langt"
        ) : (
          "Inkl. mva. og frakt"
        )
      }
    />
  );
}

export function KpiSkeleton() {
  return <div className="glass-kort h-[86px] animate-pulse rounded-[20px]" aria-hidden />;
}

/**
 * The row at the top of Hjem (Ryan 2026-11-28): the sales of the month the calendar shows, and today's
 * orders, new customers and what is waiting (orders to send, or today's appointments), as slim cards
 * over the calendar, so all of it shows without scrolling. The sales per day are in Statistikk.
 */
export function HomeStats({
  sales,
  today,
  customers,
  waiting,
  orders,
  hrefs,
}: {
  /** The sales card, which follows the calendar's month (MonthSalesKpi in its own Suspense) */
  sales: React.ReactNode;
  today: { orders: number; giftCards: number; newCustomers: number };
  customers: number;
  /** The fourth card: orders to send, or today's appointments */
  waiting: { label: string; n: number; note: string; href: string } | null;
  /** The orders card, named for what the business sells (null without a shop or gift cards), and where it goes */
  orders: { label: string; href: string } | null;
  /** Where the customers card goes (Statistikk where the business has no page for them) */
  hrefs: { customers: string };
}) {
  const count = today.orders + today.giftCards;
  const cards = 1 + [sales, orders, waiting].filter(Boolean).length;
  return (
    <div className={cn("grid grid-cols-2 gap-3", cards >= 4 ? "xl:grid-cols-4" : cards === 3 ? "xl:grid-cols-3" : "xl:grid-cols-2")} role="group" aria-label="Tallene">
      {sales}
      {orders && (
        <Kpi
          href={orders.href}
          icon={ShoppingBag}
          tint="blue"
          label={orders.label}
          value={number.format(count)}
          note={count ? [today.orders && `${today.orders} ${today.orders === 1 ? "ordre" : "ordrer"}`, today.giftCards && `${today.giftCards} gavekort`].filter(Boolean).join(" · ") : "Ingen ennå i dag"}
        />
      )}
      <Kpi href={hrefs.customers} icon={UserPlus} tint="yellow" label="Nye kunder i dag" value={number.format(today.newCustomers)} note={`${number.format(customers)} ${customers === 1 ? "kunde" : "kunder"} i alt`} />
      {waiting && <Kpi href={waiting.href} icon={Package} tint="orange" label={waiting.label} value={number.format(waiting.n)} note={waiting.note} />}
    </div>
  );
}

export function LatestSales({ orders, giftCards }: { orders: DashboardOrder[]; giftCards: SoldGiftCard[] }) {
  const latest = salesOf(orders, giftCards).slice(0, 5);
  return (
    <section className="hjem-kort glass-kort overflow-hidden rounded-[22px]" aria-labelledby="siste-salg">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 id="siste-salg" className="text-[15px]">Siste salg</h2>
        <Link href="/admin/ordrer" className="text-xs text-foreground/60 hover:text-foreground">
          Alle ordrer →
        </Link>
      </div>
      {latest.length === 0 ? (
        <p className="px-5 py-6 text-sm text-foreground/60">Ingen salg ennå.</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {latest.map((x) => {
            const gift = x.kind === "gift";
            const href = gift ? `/admin/gavekort/${x.card.id}` : `/admin/ordrer/${x.order.id}`;
            const who = gift ? x.card.buyerName || x.card.buyerEmail : x.order.name || x.order.email;
            return (
              <li key={`${x.kind}-${gift ? x.card.id : x.order.id}`}>
                <Link href={href} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-secondary/40">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{who}</span>
                    <span className="block text-xs text-foreground/60">
                      {gift ? when.format(x.at) : `#${x.order.id} · ${when.format(x.at)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    {gift ? (
                      <StatusBadge tone="info">Gavekort</StatusBadge>
                    ) : (
                      <OrderStatus order={x.order} />
                    )}
                    <span className="stat-number text-base">{kr(x.ore)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export async function TopProducts() {
  const stats = await productStats(7);
  const top = [...stats.rows].sort((a, b) => b.views - a.views || b.orders - a.orders).filter((r) => r.views > 0).slice(0, 5);
  return (
    <section className="hjem-kort glass-kort overflow-hidden rounded-[22px]" aria-labelledby="mest-sett">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 id="mest-sett" className="text-[15px]">Mest sett siste 7 dager</h2>
        <Link href="/admin/statistikk?dager=7" className="text-xs text-foreground/60 hover:text-foreground">
          Statistikk →
        </Link>
      </div>
      {top.length === 0 ? (
        <p className="px-5 py-6 text-sm text-foreground/60">Ingen produktvisninger ennå.</p>
      ) : (
        <ul className="divide-y border-t text-sm">
          {top.map((r) => (
            <li key={r.productId} className="px-5 py-3">
              <div className="flex items-center justify-between gap-3">
                <Link href={`/admin/produkter/${r.productId}`} className="min-w-0 truncate hover:underline">
                  {r.name}
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">
                  <span className="stat-number text-base text-foreground">{number.format(r.views)}</span> visninger
                  {r.addsToCart > 0 && ` · ${number.format(r.addsToCart)} i kurv`}
                </span>
              </div>
              {/* How it compares with the most viewed product */}
              <div className="mt-1.5 h-1 rounded-full bg-secondary" aria-hidden>
                <div className="h-full rounded-full bg-[#8fae7f]" style={{ width: `${(r.views / top[0].views) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function StatsSkeleton() {
  return <div className="h-[7.25rem] animate-pulse rounded-2xl border bg-card" />;
}

