import Link from "@/components/admin/Link";
import { CalendarDays, ChevronLeft, ChevronRight, CalendarClock, Gift, GraduationCap, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import { calendarMonth, dayEvents, upcomingEvents, type CalendarEvent, type CalendarScope } from "@/lib/admin/dashboard";
import { osloParts } from "@/lib/booking/time";

// The calendar on Hjem (Ryan 2026-11-28): the month with a dot on each day for its appointments, course
// sessions and orders, and beside it what happens on the chosen day (today unless another is clicked):
// the appointments, sessions, orders and gift cards, for whatever the business has switched on. The
// arrows go a month back or ahead; the address keeps the month and the day (?maned=YYYY-MM&dag=YYYY-MM-DD).

const WEEKDAYS = ["man", "tir", "ons", "tor", "fre", "lør", "søn"];
const monthName = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Oslo" });
const clock = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const upper = (text: string) => text.replace(/^./, (c) => c.toUpperCase());

/** The colour and icon of each kind of thing, the same in the dots, the key and the list */
const KINDS = {
  booking: { dot: "bg-primary", tint: "bg-accent text-accent-foreground", icon: CalendarClock, one: "time", many: "timer", key: "Timer" },
  kurs: { dot: "bg-[#e08a2c]", tint: "bg-[#fdebd6] text-[#b0621a]", icon: GraduationCap, one: "kurs", many: "kurs", key: "Kurs" },
  ordre: { dot: "bg-[#2f62a3]", tint: "bg-[#e3eefb] text-[#2f62a3]", icon: Receipt, one: "ordre", many: "ordrer", key: "Ordrer" },
  gavekort: { dot: "bg-[#2f62a3]", tint: "bg-[#FFEC9E] text-[#5c4a00]", icon: Gift, one: "gavekort", many: "gavekort", key: "Gavekort" },
} as const;

/** The month and the day the calendar shows: from the address, or this month and today in Oslo */
export function calendarView(asked: { maned?: string; dag?: string }): { month: string; day: string } {
  const today = osloParts(new Date()).date;
  const day = asked.dag && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(asked.dag) ? asked.dag : null;
  const month = asked.maned && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked.maned) ? asked.maned : (day ?? today).slice(0, 7);
  // A day outside the month shown gives way to today, or to the first of the month
  const chosen = day?.startsWith(month) ? day : today.startsWith(month) ? today : `${month}-01`;
  return { month, day: chosen };
}

function shiftMonth(month: string, n: number): string {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

export default async function HomeCalendar({ month, day, scope }: { month: string; day: string; scope: CalendarScope }) {
  const today = osloParts(new Date()).date;
  const any = scope.booking || scope.courses || scope.shop || scope.giftCards;
  const [days, events] = await Promise.all([calendarMonth(month, scope), any ? dayEvents(day, scope) : []]);
  // Nothing on today: what comes next instead (appointments and courses)
  const next = day === today && events.length === 0 && (scope.booking || scope.courses) ? await upcomingEvents(scope) : [];
  const first = new Date(`${month}-01T12:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const arrow = "glass-rad grid h-8 w-8 place-items-center rounded-full text-foreground/70 transition-colors hover:text-foreground";
  const shown = (["booking", "kurs", "ordre"] as const).filter((k) => (k === "booking" ? scope.booking : k === "kurs" ? scope.courses : scope.shop || scope.giftCards));
  const counts = (Object.keys(KINDS) as (keyof typeof KINDS)[])
    .map((k) => ({ k, n: events.filter((x) => x.kind === k).length }))
    .filter((x) => x.n > 0)
    .map(({ k, n }) => `${n} ${n === 1 ? KINDS[k].one : KINDS[k].many}`);

  return (
    <section aria-labelledby="kalender" className="glass-kort relative overflow-hidden rounded-[22px]">
      <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="p-4 md:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e3eefb] text-[#2f62a3]" aria-hidden>
                <CalendarDays className="h-5 w-5" />
              </span>
              <div>
                <h2 id="kalender" className="text-[15px]">
                  Kalender
                </h2>
                <p className="text-sm text-muted-foreground">{upper(monthName.format(first))}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {day !== today && (
                <Link href="/admin" scroll={false} className="glass-rad mr-1 rounded-full px-3 py-1.5 text-xs font-medium">
                  I dag
                </Link>
              )}
              <Link href={`/admin?maned=${shiftMonth(month, -1)}`} scroll={false} className={arrow} aria-label="Forrige måned">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Link>
              <Link href={`/admin?maned=${shiftMonth(month, 1)}`} scroll={false} className={arrow} aria-label="Neste måned">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground" aria-hidden>
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <ol className="mt-1 grid grid-cols-7 gap-x-1 gap-y-px">
            {cells.map((date, i) => {
              if (!date) return <li key={`tom-${i}`} aria-hidden />;
              const n = days[date];
              const isToday = date === today;
              const chosen = date === day;
              const label = [
                upper(dayName.format(new Date(`${date}T12:00:00Z`))),
                n?.bookings && `${n.bookings} ${n.bookings === 1 ? "time" : "timer"}`,
                n?.courses && `${n.courses} kurs`,
                n?.orders && `${n.orders} ${n.orders === 1 ? "ordre" : "ordrer"}`,
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <li key={date}>
                  <Link
                    href={`/admin?maned=${month}&dag=${date}`}
                    scroll={false}
                    aria-label={label}
                    aria-current={chosen ? "date" : undefined}
                    className={cn(
                      "mx-auto flex h-10 w-10 flex-col items-center justify-center gap-0.5 rounded-[14px] transition-colors",
                      chosen ? "bg-white shadow-[inset_0_0_0_1.5px_rgb(40_115_81/0.45),0_4px_12px_-8px_rgb(20_40_30/0.4)]" : n ? "bg-white/60 hover:bg-white/90" : "hover:bg-white/70"
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-6 w-6 place-items-center rounded-full text-[13px] tabular-nums",
                        isToday ? "bg-primary font-semibold text-primary-foreground" : chosen ? "font-semibold text-foreground" : date < today ? "text-foreground/40" : "text-foreground/85"
                      )}
                    >
                      {Number(date.slice(8))}
                    </span>
                    <span className="flex h-1.5 items-center gap-1" aria-hidden>
                      {n?.bookings ? <span className={cn("h-1.5 w-1.5 rounded-full", KINDS.booking.dot)} /> : null}
                      {n?.courses ? <span className={cn("h-1.5 w-1.5 rounded-full", KINDS.kurs.dot)} /> : null}
                      {n?.orders ? <span className={cn("h-1.5 w-1.5 rounded-full", KINDS.ordre.dot)} /> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {shown.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
              {shown.map((k) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", KINDS[k].dot)} aria-hidden /> {KINDS[k].key}
                </span>
              ))}
            </p>
          )}
        </div>

        {/* The chosen day */}
        <div className="flex min-h-0 flex-col border-t border-white/60 bg-white/25 p-4 md:px-5 lg:border-l lg:border-t-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[15px]">{day === today ? "I dag" : upper(dayName.format(new Date(`${day}T12:00:00Z`)))}</h3>
            {counts.length > 0 && <p className="truncate text-xs text-muted-foreground">{counts.join(" · ")}</p>}
          </div>

          {!any ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Her kommer timer, kurs og ordrer når dere slår dem på under{" "}
              <Link href="/admin/funksjoner" className="font-medium text-foreground underline underline-offset-2">
                Oversikt
              </Link>
              .
            </p>
          ) : events.length > 0 ? (
            <ul className="mt-3 max-h-[252px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
              {events.map((x, i) => (
                <li key={`${x.kind}-${i}`}>
                  <EventRow event={x} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <p className="text-sm text-muted-foreground">{day === today ? "Ingenting i dag ennå." : day < today ? "Ingenting denne dagen." : "Ingenting planlagt denne dagen."}</p>
              {next.length > 0 && (
                <>
                  <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Det som kommer</p>
                  <ul className="space-y-2">
                    {next.map((x, i) => (
                      <li key={`${x.kind}-${i}`}>
                        <EventRow event={x} withDay />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {any && (
            <div className="mt-auto flex flex-wrap gap-2 pt-4">
              {scope.booking && (
                <>
                  <Link href={`/admin/booking?dag=${day}`} className="glass-rad rounded-full px-3.5 py-1.5 text-xs font-medium">
                    Åpne dagen i timebestillingen
                  </Link>
                  {day >= today && (
                    <Link href="/admin/booking/ny" className="knapp knapp-bla bg-primary text-primary-foreground">
                      Legg inn en time
                    </Link>
                  )}
                </>
              )}
              {scope.courses && !scope.booking && (
                <Link href="/admin/kurs" className="glass-rad rounded-full px-3.5 py-1.5 text-xs font-medium">
                  Alle kursene
                </Link>
              )}
              {scope.shop && (
                <Link href="/admin/ordrer" className="glass-rad rounded-full px-3.5 py-1.5 text-xs font-medium">
                  Alle ordrer
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function EventRow({ event: x, withDay = false }: { event: CalendarEvent; withDay?: boolean }) {
  const kind = KINDS[x.kind];
  const Icon = kind.icon;
  return (
    <Link href={x.href} className="glass-rad group flex items-center gap-3 rounded-xl px-3 py-2">
      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", kind.tint)} aria-hidden>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{x.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {withDay && `${weekday.format(x.at)} · `}
          {clock.format(x.at)} · {x.note}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-foreground/30 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground/60" aria-hidden />
    </Link>
  );
}

export function CalendarSkeleton() {
  return <div className="glass-kort h-[360px] animate-pulse rounded-[22px]" aria-hidden />;
}
