import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import { redirect } from "next/navigation";
import { and, count, eq, inArray, or, sql } from "drizzle-orm";
import { BadgePercent, CalendarDays, Clock, Sparkles, Users } from "lucide-react";
import { AttentionBox, Figures, PartCards, SetupCards, type OverviewPart } from "@/components/admin/overview";
import { PageHeader } from "@/components/admin/page-kit";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import { moduleRequestsOf } from "@/lib/tenant/self-serve";
import { getWords } from "@/lib/tenant/get-words";
import { STUDIO_CARDS } from "@/plugins/admin";
import { HEALTH_PLUGINS } from "@/plugins/registry";

export const metadata = { title: "Studio" };
export const dynamic = "force-dynamic";

const number = new Intl.NumberFormat("nb-NO");
const osloDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(new Date());
// Today and the next seven days, in Oslo's time
const TODAY = sql`date_trunc('day', now() at time zone 'Europe/Oslo') at time zone 'Europe/Oslo'`;

/**
 * Admin → Studio (Ryan 2026-11-24): an overview for salons, clinics and studios, like Nettside and Butikk.
 * What needs someone now (no one to book, nothing to book), the appointments today and the next seven
 * days, a card per part (Booking, Behandlinger, Kampanjer, and the functions with `studio` in their admin.ts; only
 * those that are switched on, and what can be asked for), and what booking needs to work. Only real numbers from the business's database.
 */
export default async function StudioPage() {
  await requireAdminPage();
  const w = await getWords();
  const tenant = await getTenant();
  const m = tenant.modules;
  const selfServe = hasSelfServeAdmin(tenant);
  if (!m.booking && !STUDIO_CARDS.some((x) => m[x.ask.id]) && !m.treatments && !m.campaigns) redirect("/admin");
  const db = getDb();
  const b = schema.bookings;
  const st = schema.staff;
  const sv = schema.bookingServices;
  const t = schema.treatments;
  const c = schema.campaigns;
  const today = osloDay();
  const zero = Promise.resolve([{ n: 0 }]);

  const [[todays], [week], [staff], [services], [treatments], [campaigns], asked] = await Promise.all([
    m.booking
      ? db
          .select({ n: count() })
          .from(b)
          .where(and(inArray(b.status, ["confirmed", "completed"]), sql`${b.startsAt} >= ${TODAY}`, sql`${b.startsAt} < ${TODAY} + interval '1 day'`))
      : zero,
    m.booking
      ? db
          .select({ n: count() })
          .from(b)
          .where(and(eq(b.status, "confirmed"), sql`${b.startsAt} >= now()`, sql`${b.startsAt} < ${TODAY} + interval '8 days'`))
      : zero,
    m.booking ? db.select({ n: count() }).from(st).where(eq(st.active, true)) : zero,
    m.booking ? db.select({ n: count() }).from(sv).where(eq(sv.published, true)) : zero,
    m.treatments ? db.select({ n: count() }).from(t).where(eq(t.published, true)) : zero,
    // Running now: published, started (or no start) and not ended (or no end)
    m.campaigns
      ? db
          .select({ n: count() })
          .from(c)
          .where(and(eq(c.published, true), or(eq(c.startsOn, ""), sql`${c.startsOn} <= ${today}`), or(eq(c.endsOn, ""), sql`${c.endsOn} >= ${today}`)))
      : zero,
    // What the business has asked Tuli for, and not got yet
    selfServe && STUDIO_CARDS.some((x) => !m[x.ask.id]) ? moduleRequestsOf().then((list) => list.filter((x) => x.status === "ny").map((x) => x.module)) : Promise.resolve([]),
  ]);

  const now_ = [
    m.booking && staff.n === 0 && { href: "/admin/booking/oppsett#behandlere", text: `Ingen ${w.staffPlural} er lagt inn: kundene kan ikke bestille time ennå` },
    m.booking && services.n === 0 && { href: "/admin/booking/oppsett#tjenester", text: "Ingen tjenester er publisert: det er ingenting å bestille ennå" },
  ].filter((x): x is { href: string; text: string } => Boolean(x));

  const parts: (OverviewPart | false | undefined)[] = [
    m.booking && {
      href: "/admin/booking",
      icon: CalendarDays,
      title: "Booking",
      text: `Timene kundene har bestilt, i kalenderen per ${w.staff}.`,
      fact: todays.n > 0 ? `${number.format(todays.n)} ${todays.n === 1 ? "time" : "timer"} i dag` : "Ingen timer i dag",
    },
    ...STUDIO_CARDS.map(({ ask, studio }) =>
      m[ask.id]
        ? { href: ask.href, icon: ask.icon, title: ask.label, ...studio }
        : // Not switched on: Tuli sets it up with the business, so it is asked for
          selfServe &&
          (w.health || !HEALTH_PLUGINS.includes(ask.id)) && {
            href: `/admin/funksjoner/alle#${ask.id}`,
            icon: ask.icon,
            title: ask.label,
            text: ask.text,
            fact: asked.includes(ask.id) ? "Dere har bedt om tilgang" : "Be om tilgang",
          }
    ),
    m.treatments && {
      href: "/admin/behandlinger",
      icon: Sparkles,
      title: w.Services,
      text: "Det dere tilbyr, med priser, på nettsiden.",
      fact: `${number.format(treatments.n)} publisert`,
      attention: treatments.n === 0,
    },
    m.campaigns && {
      href: "/admin/kampanjer",
      icon: BadgePercent,
      title: "Kampanjer",
      text: `Tilbud i en periode, på forsiden og ved ${w.services}.`,
      fact: campaigns.n > 0 ? `${number.format(campaigns.n)} ${campaigns.n === 1 ? "kampanje" : "kampanjer"} nå` : "Ingen kampanjer nå",
    },
  ];
  const shown = parts.filter((x): x is OverviewPart => Boolean(x));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Studio" summary={`Timene, ${w.services} og tilbudene, på ett sted.`} />
      <div className="space-y-8">
        {m.booking && <AttentionBox items={now_} calm="Kundene kan bestille time, og det er tjenester å velge mellom." />}
        {m.booking && (
          <Figures
            label="Timene"
            items={[
              { label: "Timer i dag", value: number.format(todays.n) },
              { label: "Timer de neste 7 dagene", value: number.format(week.n) },
            ]}
            note="Bekreftede timer. Avbestilte og timer kunden ikke kom til, er ikke med."
          />
        )}
        <PartCards id="deler" title="I studioet" parts={shown} />
        {m.booking && (
          <SetupCards
            items={[
              {
                href: "/admin/booking/oppsett#behandlere",
                icon: Users,
                title: w.StaffPlural,
                ok: staff.n > 0,
                okText: `${number.format(staff.n)} ${staff.n === 1 ? w.staff : w.staffPlural}`,
                notText: `Ingen ${w.staffPlural} ennå`,
              },
              {
                href: "/admin/booking/oppsett#tjenester",
                icon: Clock,
                title: "Tjenester",
                ok: services.n > 0,
                okText: `${number.format(services.n)} kan bestilles`,
                notText: "Ingen tjenester publisert ennå",
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
