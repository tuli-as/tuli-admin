import Link from "@/components/admin/Link";
import { ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { FilterTabs, PageHeader } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { bookingsByDay, listShifts, listStaff } from "../../../lib/setup";
import { addDays, osloParts, weekdayOf } from "@/lib/booking/time";
import { shiftMonth, staffColors } from "../../../lib/colors";
import MonthView from "./MonthView";
import ShiftWeek from "./ShiftWeek";
import { switchToShifts } from "../oppsett/actions";
import { getWords } from "@/lib/tenant/get-words";

// Admin → Timebestilling → Vakter (a clinic, 2026-11-30: «det e viktig at vi kan styre booking og listene selv da vi
// bestemmer selv når vi starter og slutter»). For staff on «Egne vakter»: their working times week by week, date
// by date, and the month to look at (MonthView.tsx), one person or everyone. Outside the setup pages, so it works
// on a phone too: changing next week's hours is daily work.

export const metadata = { title: "Vakter" };

const weekDay = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const weekTitle = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", timeZone: "UTC" });
const noon = (date: string) => new Date(`${date}T12:00:00Z`);
const monthTitle = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: "UTC" });

/** ISO week number, for «Uke 50» */
function weekNumber(monday: string): number {
  const thursday = noon(addDays(monday, 3));
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - jan1) / 86_400_000 / 7) + 1;
}


export default async function ShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ behandler?: string; uke?: string; kopier?: string; visning?: string; maned?: string }>;
}) {
  await requireAdminPage();
  const w = await getWords();
  const { behandler, uke, kopier, visning, maned } = await searchParams;
  const active = (await listStaff()).filter((s) => s.active);
  const staff = active.filter((s) => s.schedule === "vakter");
  // Week (to edit) or month (to look at, one person or everyone)
  const monthView = visning === "maned";
  const everyone = monthView && behandler === "alle";
  const member = staff.find((s) => s.id === Number(behandler)) ?? staff[0];

  const today = osloParts(new Date()).date;
  const thisMonday = addDays(today, 1 - weekdayOf(today));
  const asked = uke && /^\d{4}-\d{2}-\d{2}$/.test(uke) ? uke : today;
  const monday = addDays(asked, 1 - weekdayOf(asked));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const copying = kopier === "1";
  const href = (q: { uke?: string; kopier?: boolean; id?: number }) => {
    const p = new URLSearchParams();
    const id = q.id ?? member?.id;
    if (id) p.set("behandler", String(id));
    if (q.uke && q.uke !== thisMonday) p.set("uke", q.uke);
    if (q.kopier) p.set("kopier", "1");
    return `/admin/booking/vakter?${p}`;
  };
  const thisMonth = today.slice(0, 7);
  const month = maned && /^\d{4}-\d{2}$/.test(maned) ? maned : monthView ? thisMonth : monday.slice(0, 7);
  const monthHref = (q: { maned?: string; who?: number | "alle" }) => {
    const p = new URLSearchParams({ visning: "maned" });
    const who = q.who ?? (everyone ? "alle" : member?.id);
    if (who) p.set("behandler", String(who));
    if (q.maned && q.maned !== thisMonth) p.set("maned", q.maned);
    return `/admin/booking/vakter?${p}`;
  };
  // From the month back to the week of a day: the week that day is in
  const weekOf = (day: string) => addDays(day, 1 - weekdayOf(day));

  if (!member) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title="Vakter" back={{ href: "/admin/booking", label: "Kalenderen" }} />
        <section className="glass-kort space-y-3 rounded-[22px] p-5 text-sm">
          <p className="text-foreground/75">
            Her legges tidene inn uke for uke, for {w.staffPlural} som ikke har de samme tidene hver uke. Ingen bruker egne vakter ennå.
          </p>
          {active.length === 0 ? (
            <p className="text-foreground/75">
              Ingen {w.staffPlural} ennå. Trykk «Sett opp timebestilling» i <Link href="/admin/booking" className="underline">kalenderen</Link> først.
            </p>
          ) : (
            <ul className="space-y-2">
              {active.map((s) => (
                <li key={s.id}>
                  <form action={switchToShifts} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="id" value={s.id} />
                    <span className="min-w-0 flex-1 font-medium">{s.name}</span>
                    <button type="submit" className="rounded-full border bg-card px-4 py-2 hover:bg-secondary">
                      Bruk egne vakter
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  const tabs = (
    <FilterTabs
      label="Uke eller måned"
      items={[
        { href: href({ uke: monthView ? (month === thisMonth ? thisMonday : weekOf(`${month}-01`)) : monday }), label: "Uke", active: !monthView },
        { href: monthHref({ maned: month }), label: "Måned", active: monthView },
      ]}
    />
  );
  const people = (
    <nav aria-label="Hvem" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
      {monthView && staff.length > 1 && (
        <Link
          href={monthHref({ maned: month, who: "alle" })}
          aria-current={everyone ? "page" : undefined}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${everyone ? "bg-foreground text-background" : "border bg-card hover:bg-secondary"}`}
        >
          Alle
        </Link>
      )}
      {staff.length > 1 &&
        staff.map((s) => {
          const active = !everyone && s.id === member.id;
          return (
            <Link
              key={s.id}
              href={monthView ? monthHref({ maned: month, who: s.id }) : href({ id: s.id, uke: monday })}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${active ? "bg-foreground text-background" : "border bg-card hover:bg-secondary"}`}
            >
              {s.name}
            </Link>
          );
        })}
    </nav>
  );

  if (monthView) {
    const shown = everyone ? staff : [member];
    const first = `${month}-01`;
    const from = addDays(first, 1 - weekdayOf(first));
    const to = addDays(from, 7 * 6 - 1);
    const [monthShifts, ...counts] = await Promise.all([listShifts(from, to), ...shown.map((p) => bookingsByDay(p.id, from, to))]);
    const colors = staffColors(staff);
    const booked = new Map<string, number>();
    shown.forEach((p, i) => counts[i].forEach((list, day) => booked.set(`${p.id}|${day}`, list.length)));
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <PageHeader title="Vakter" back={{ href: "/admin/booking", label: "Kalenderen" }} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {people}
          {tabs}
        </div>
        <section aria-labelledby="maned" className="glass-kort rounded-[22px] p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="maned" className="font-serif text-2xl first-letter:uppercase">
              {monthTitle.format(noon(first))}
            </h2>
            <nav aria-label="Måneder" className="flex shrink-0 items-center gap-1">
              <Link href={monthHref({ maned: shiftMonth(month, -1) })} className="rounded-full border bg-card p-2.5 hover:bg-secondary" aria-label="Forrige måned">
                <ChevronLeft className="h-4 w-4" />
              </Link>
              {month !== thisMonth && (
                <Link href={monthHref({})} className="rounded-full border bg-card px-3 py-2 text-sm hover:bg-secondary">
                  I dag
                </Link>
              )}
              <Link href={monthHref({ maned: shiftMonth(month, 1) })} className="rounded-full border bg-card p-2.5 hover:bg-secondary" aria-label="Neste måned">
                <ChevronRight className="h-4 w-4" />
              </Link>
            </nav>
          </div>
          <MonthView
            month={month}
            today={today}
            people={shown.map((p) => ({ id: p.id, name: p.name, color: colors.get(p.id)! }))}
            shifts={monthShifts.filter((x) => shown.some((p) => p.id === x.staffId))}
            booked={booked}
            weekHref={(day, id) => href({ id: id ?? staff[0]?.id, uke: weekOf(day) })}
          />
          <p className="mt-3 text-xs text-foreground/55">Trykk på en dag for å endre vaktene den uken.</p>
        </section>
      </div>
    );
  }

  const [shifts, booked, recent] = await Promise.all([
    listShifts(copying ? addDays(monday, -7) : monday, copying ? addDays(monday, -1) : days[6], member.id),
    bookingsByDay(member.id, monday, days[6]),
    listShifts(addDays(monday, -28), addDays(monday, 13), member.id),
  ]);
  const periodsOn = (day: string) =>
    shifts.filter((x) => x.day === (copying ? addDays(day, -7) : day)).map((x) => ({ startMin: x.startMin, endMin: x.endMin }));
  // The shift a day gets when it is switched on: the one used most in the weeks around, else 09–16
  const counts = new Map<string, number>();
  for (const x of recent) counts.set(`${x.startMin}-${x.endMin}`, (counts.get(`${x.startMin}-${x.endMin}`) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const usual = top ? { startMin: Number(top.split("-")[0]), endMin: Number(top.split("-")[1]) } : { startMin: 9 * 60, endMin: 16 * 60 };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Vakter" back={{ href: "/admin/booking", label: "Kalenderen" }} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {people}
        {tabs}
      </div>

      <section aria-labelledby="uke" className="glass-kort rounded-[22px] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="uke" className="font-serif text-2xl">
              Uke {weekNumber(monday)}
            </h2>
            <p className="mt-0.5 text-sm text-foreground/70">
              {weekTitle.format(noon(monday))} – {weekTitle.format(noon(days[6]))}
            </p>
          </div>
          <nav aria-label="Uker" className="flex shrink-0 items-center gap-1">
            <Link href={href({ uke: addDays(monday, -7) })} className="rounded-full border bg-card p-2.5 hover:bg-secondary" aria-label="Forrige uke">
              <ChevronLeft className="h-4 w-4" />
            </Link>
            {monday !== thisMonday && (
              <Link href={href({})} className="rounded-full border bg-card px-3 py-2 text-sm hover:bg-secondary">
                I dag
              </Link>
            )}
            <Link href={href({ uke: addDays(monday, 7) })} className="rounded-full border bg-card p-2.5 hover:bg-secondary" aria-label="Neste uke">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </nav>
        </div>
        <div className="mb-4 mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-foreground/70">Slå på dagene {member.name} jobber. Kundene kan bare bestille innenfor vaktene.</p>
          {!copying && (
            <Link href={href({ uke: monday, kopier: true })} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm hover:bg-secondary">
              <Copy className="h-4 w-4" aria-hidden /> Som forrige uke
            </Link>
          )}
        </div>
        {copying && (
          <p role="status" className="mb-4 rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
            Tidene fra forrige uke er fylt inn. Rett det som er annerledes, og trykk Lagre vaktene.
          </p>
        )}
        <ShiftWeek
          key={`${member.id}-${monday}-${copying}`}
          staffId={member.id}
          monday={monday}
          usual={usual}
          copied={copying}
          days={days.map((d) => ({
            date: d,
            label: weekDay.format(noon(d)),
            periods: periodsOn(d),
            past: d < today,
            today: d === today,
            booked: booked.get(d) ?? [],
          }))}
        />
      </section>
    </div>
  );
}
