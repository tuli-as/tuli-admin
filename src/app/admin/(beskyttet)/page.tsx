import { Suspense } from "react";
import { CalendarDays } from "lucide-react";
import Link from "@/components/admin/Link";
import { getAdminAccess, requireAdminPage } from "@/lib/auth/admin";
import { AREA_IDS, AREAS, modulesFor, type Area } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { customerCounts, dashboardGiftCards, dashboardOrders, todayCounts } from "@/lib/admin/dashboard";
import { osloParts } from "@/lib/booking/time";
import { getShopifyImageStatus } from "./bilder-actions";
import ShopifyImageMigration from "./ShopifyImageMigration";
import { AttentionChips } from "@/components/admin/page-kit";
import { HomeStats, KpiSkeleton, LatestSales, MonthSalesKpi, StatsSkeleton, TopProducts } from "./DashboardStats";
import { getTenant } from "@/lib/tenant/context";
import type { TenantModules } from "@/lib/tenant/types";
import GettingStarted from "./GettingStarted";
import HomeCalendar, { CalendarSkeleton, calendarView } from "./HomeCalendar";
import { CUSTOMER_PLUGINS } from "@/plugins/registry";
import { pluginAttention, pluginOrdersToday, pluginWaiting } from "@/plugins/server";

export const metadata = { title: "Hjem" };

const today = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Oslo" });

/** God morgen, dag, kveld or natt, by the clock in Oslo */
function greeting(now: Date): string {
  const hour = Math.floor(osloParts(now).minutes / 60);
  return hour < 5 ? "God natt" : hour < 10 ? "God morgen" : hour < 18 ? "God dag" : "God kveld";
}

// Admin → Hjem («Oversikt» until 2026-11-28; Ryan 2026-11-21): a greeting and shortcuts at the top, «Kom
// i gang» for a new business, «Trenger deg nå» with only what is waiting (nothing when nothing is), the
// calendar with the appointments and courses, then the sales. Every card opens its own page.
// Everything comes from the business's own database; what the business has not switched on is left out.
// The top is drawn at once and the numbers stream in after (Suspense), each fetched as a small query
// (src/lib/admin/dashboard.ts).

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ maned?: string; dag?: string; "ingen-tilgang"?: string }> }) {
  const [admin, tenant, params, access] = await Promise.all([requireAdminPage(), getTenant(), searchParams, getAdminAccess()]);
  // Only what the person's role opens (Ryan 2026-11-29): a designer sees no sales, a bookkeeper no bookings
  const areas = access?.areas ?? AREA_IDS;
  const modules = modulesFor(tenant.modules, areas);
  const daily = areas.some((a) => ["salg", "timer", "kasse", "kunder", "statistikk"].includes(a));
  const sees = (a: Area) => areas.includes(a);
  const shop = Boolean(modules.shop);
  const booking = Boolean(modules.booking);
  const courses = Boolean(modules.courses);
  const { month, day } = calendarView(params);
  const scope = { booking, courses, shop, giftCards: Boolean(modules.giftCards) };
  const firstName = admin.name.trim().split(/\s+/)[0];
  const now = new Date();

  return (
    <div className="relative mx-auto max-w-5xl">
      <header className="relative mb-5">
        <p className="glass-pille inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-foreground/70">
          <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
          {today.format(now).replace(/^./, (c) => c.toUpperCase())}
        </p>
        <h1 className="mt-3 text-3xl md:text-[40px] md:leading-[1.05]">
          {greeting(now)}
          {firstName && (
            <>
              , <span className="accent-word">{firstName}</span>
            </>
          )}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Her er det som skjer i {tenant.name}.</p>
      </header>

      {params["ingen-tilgang"] !== undefined && (
        <p role="status" className="mb-4 rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
          Rollen din har ikke tilgang til den siden. Spør eieren av bedriften hvis du trenger den.
        </p>
      )}

      {tenant.createdVia === "registrering" && sees("innstillinger") && (
        <Suspense fallback={<div className="glass-kort relative mb-3 h-[92px] animate-pulse rounded-[22px]" aria-hidden />}>
          <GettingStarted />
        </Suspense>
      )}

      {/* The numbers, then the month's appointments and courses (the key fetches the calendar again when
          the month changes), so all of it shows without scrolling (Ryan 2026-11-28); the latest sales under */}
      {!daily ? (
        <MyAreas areas={areas} />
      ) : (
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData
          modules={modules}
          sales={
            !(sees("salg") || sees("statistikk")) ? null :
            <Suspense key={month} fallback={<KpiSkeleton />}>
              <MonthSalesKpi month={month} thisMonth={month === osloParts(now).date.slice(0, 7)} />
            </Suspense>
          }
          calendar={
            <Suspense key={month} fallback={<CalendarSkeleton />}>
              <HomeCalendar month={month} day={day} scope={scope} />
            </Suspense>
          }
        />
      </Suspense>
      )}

      {shop && (
        <Suspense fallback={null}>
          <ImageMigration />
        </Suspense>
      )}
    </div>
  );
}

/** The functions that give the business customers, so Kunder is in the menu (as in AdminNav.tsx) */
const HAS_CUSTOMERS = CUSTOMER_PLUGINS;

/** «Trenger deg nå», the numbers, the calendar and the latest sales: the numbers fetched together, in parallel.
 *  What is waiting, the fourth card and the name of today's sales come from the plugins that are on
 *  (`home` in src/plugins/<id>/server.ts): orders to send before today's appointments, orders before gift cards. */
async function DashboardData({ modules, sales, calendar }: { modules: TenantModules; sales: React.ReactNode; calendar: React.ReactNode }) {
  const shop = Boolean(modules.shop);
  const [orders, giftCards, customers, waiting, todays, attention] = await Promise.all([
    shop ? dashboardOrders() : [],
    modules.giftCards ? dashboardGiftCards() : [],
    customerCounts(),
    pluginWaiting(modules),
    todayCounts({ shop, giftCards: Boolean(modules.giftCards) }),
    pluginAttention(modules),
  ]);
  const hasSales = orders.length > 0 || giftCards.length > 0;

  return (
    <div className="relative">
      <AttentionChips heading="Trenger deg nå" items={attention} className="relative mb-4" />

      <HomeStats
        sales={sales}
        today={todays}
        customers={customers.total}
        waiting={waiting}
        orders={pluginOrdersToday(modules)}
        hrefs={{ customers: HAS_CUSTOMERS.some((m) => modules[m]) ? "/admin/kunder" : "/admin/statistikk" }}
      />

      <div className="mt-3">{calendar}</div>

      {hasSales && (
        <div className={cn("mt-3 grid grid-cols-1 gap-3", shop && "lg:grid-cols-2")}>
          <LatestSales orders={orders} giftCards={giftCards} />
          {shop && (
            <Suspense fallback={<StatsSkeleton />}>
              <TopProducts />
            </Suspense>
          )}
        </div>
      )}
    </div>
  );
}

/** Where the numbers and the calendar come while they load: the same shape, so nothing jumps */
function DashboardSkeleton() {
  return (
    <div className="relative" aria-hidden>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <div className="mt-3">
        <CalendarSkeleton />
      </div>
    </div>
  );
}

/** Moving the shop's images from Shopify, while any are left */
async function ImageMigration() {
  const status = await getShopifyImageStatus();
  return status ? <ShopifyImageMigration status={status} /> : null;
}

/** For a role without the daily work (a designer, Ryan 2026-11-29): the parts of the admin they have */
function MyAreas({ areas }: { areas: Area[] }) {
  const mine = AREAS.filter((a) => areas.includes(a.id));
  return (
    <section aria-labelledby="dine-omrader">
      <h2 id="dine-omrader" className="mb-3 text-lg">
        Det du har tilgang til
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {mine.map((a) => (
          <li key={a.id}>
            <Link href={a.paths[0]} className="glass-kort hjem-kort block h-full rounded-[22px] p-4">
              <span className="block font-semibold">{a.label}</span>
              <span className="mt-0.5 block text-sm text-foreground/65">{a.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
