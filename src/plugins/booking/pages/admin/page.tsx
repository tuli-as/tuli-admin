import Link from "@/components/admin/Link";
import { FilterTabs, PageAction, PageHeader } from "@/components/admin/page-kit";
import { CalendarClock, ChevronLeft, ChevronRight, Plus, Settings } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAbsences, listCalendar, type CalendarBooking } from "../../lib/data";
import { listAllHours, listServicesByTreatment, listShifts, listStaff, type Staff } from "../../lib/setup";
import { addDays, formatMinutes, osloParts, osloToUtc, weekdayOf } from "@/lib/booking/time";
import { cn } from "@/lib/utils";
import { shiftMonth, STAFF_COLORS, staffColors } from "../../lib/colors";
import { getWords } from "@/lib/tenant/get-words";
import { quickSetupBooking } from "./oppsett/actions";
import { DESKTOP_NOTE } from "@/app/admin/(beskyttet)/desktop-only";

export const metadata = { title: "Timebestilling" };

const PX_PER_MIN = 1.1;
type View = "dag" | "uke" | "maned";
const monthName = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: "UTC" });
const WEEKDAY_SHORT = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"];

const longDay = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T12:00:00Z`);
const clock = (d: Date) => formatMinutes(osloParts(d).minutes);

const STATUS_LABEL: Record<CalendarBooking["status"], string> = {
  held: "Venter på betaling",
  confirmed: "Bestilt",
  cancelled: "Avbestilt",
  no_show: "Ikke møtt",
  completed: "Møtt",
};

function blockStyle(b: CalendarBooking, color: string) {
  if (b.status === "no_show") return { className: "border-danger-line bg-danger-soft text-[#7A3B33]", style: {} };
  if (b.status === "completed") return { className: "border-foreground/15 bg-secondary text-foreground/70", style: {} };
  if (b.status === "held") return { className: "border-dashed bg-card", style: { borderColor: color } };
  return { className: "", style: { borderColor: color, backgroundColor: `${color}33` } };
}

export default async function AdminBookingCalendar({ searchParams }: { searchParams: Promise<{ dag?: string; uke?: string; visning?: string; klar?: string; sjekk?: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const params = await searchParams;
  const today = osloParts(new Date()).date;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.dag ?? "") ? params.dag! : today;
  // Day, week or month (Ryan 2026-11-30: «Man må også kunne se måned på selve kalenderen i timebestilling»)
  const view: View = params.visning === "maned" ? "maned" : params.uke === "1" ? "uke" : "dag";
  const week = view === "uke";
  const monday = addDays(day, 1 - weekdayOf(day));
  const monthStart = `${day.slice(0, 7)}-01`;
  const gridStart = addDays(monthStart, 1 - weekdayOf(monthStart));
  const [rangeStart, rangeDays] = view === "maned" ? [gridStart, 42] : week ? [monday, 7] : [day, 1];
  const from = osloToUtc(rangeStart, 0);
  const to = osloToUtc(addDays(rangeStart, rangeDays), 0);

  const [allStaff, hours, shifts, bookings, absences, treatments] = await Promise.all([
    listStaff(),
    listAllHours(),
    view !== "dag" ? Promise.resolve([]) : listShifts(day, day),
    listCalendar(from, to),
    listAbsences(from, to),
    listServicesByTreatment(),
  ]);
  // Until something can be booked, the first step is offered here too (also on a phone)
  const bookable = treatments.some((t) => t.services.some((sv) => sv.published));
  const toCheck = Number(params.sjekk) || 0;
  const staff = allStaff.filter((s) => s.active || bookings.some((b) => b.staffId === s.id));
  // The day's working time: the shifts for staff on «vakter», the weekly hours for the others
  const onShifts = new Set(allStaff.filter((s) => s.schedule === "vakter").map((s) => s.id));
  const periods: WorkPeriod[] = [
    ...hours.filter((h) => !onShifts.has(h.staffId) && h.weekday === weekdayOf(day)).map((h) => ({ key: `u${h.id}`, staffId: h.staffId, startMin: h.startMin, endMin: h.endMin })),
    ...shifts.filter((h) => onShifts.has(h.staffId)).map((h) => ({ key: `v${h.id}`, staffId: h.staffId, startMin: h.startMin, endMin: h.endMin })),
  ];
  // Everyone gets a colour of their own, also those without one set in setup
  const colors = staffColors(allStaff);
  const colorOf = (id: number) => colors.get(id) ?? STAFF_COLORS[0];
  const nameOf = (id: number) => allStaff.find((s) => s.id === id)?.name ?? "";
  const link = (d: string, v: View = view) => `/admin/booking?dag=${d}${v === "uke" ? "&uke=1" : v === "maned" ? "&visning=maned" : ""}`;
  const prev = view === "maned" ? `${shiftMonth(day.slice(0, 7), -1)}-01` : addDays(day, week ? -7 : -1);
  const next = view === "maned" ? `${shiftMonth(day.slice(0, 7), 1)}-01` : addDays(day, week ? 7 : 1);
  const unit = view === "maned" ? "måned" : week ? "uke" : "dag";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Timebestilling"
        className="mb-4"
        actions={
          <>
            <PageAction href={`/admin/booking/ny?dag=${day}`} primary>
              <Plus className="h-4 w-4" aria-hidden /> Ny time
            </PageAction>
            {/* Always there: on a phone, Vakter is where a person is moved over to shifts */}
            {allStaff.length > 0 && (
              <PageAction href="/admin/booking/vakter">
                <CalendarClock className="h-4 w-4" aria-hidden /> Vakter
              </PageAction>
            )}
            <PageAction href="/admin/booking/oppsett">
              <Settings className="h-4 w-4" aria-hidden /> Oppsett
            </PageAction>
          </>
        }
      />

      <nav aria-label="Velg dag" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={link(prev)} className="rounded-full border bg-card p-2 hover:bg-secondary" aria-label={`Forrige ${unit}`}>
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <Link href={link(next)} className="rounded-full border bg-card p-2 hover:bg-secondary" aria-label={`Neste ${unit}`}>
          <ChevronRight className="h-4 w-4" />
        </Link>
        <Link href={link(today)} className="rounded-full border bg-card px-3.5 py-1.5 hover:bg-secondary">
          I dag
        </Link>
        <h2 className="ml-2 font-medium first-letter:uppercase">
          {view === "maned" ? monthName.format(asDate(monthStart)) : week ? `Uke fra ${shortDay.format(asDate(monday))}` : longDay.format(asDate(day))}
        </h2>
        <div className="ml-auto">
          <FilterTabs
            label="Dag, uke eller måned"
            items={[
              { href: link(day, "dag"), label: "Dag", active: view === "dag" },
              { href: link(day, "uke"), label: "Uke", active: view === "uke" },
              { href: link(day, "maned"), label: "Måned", active: view === "maned" },
            ]}
          />
        </div>
      </nav>

      {params.klar && (
        <p role="status" className="mb-4 rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          Timebestillingen er satt opp.
          {toCheck > 0 &&
            ` ${toCheck === 1 ? "Ett valg" : `${toCheck} valg`} hadde ingen varighet i prisen og venter under Oppsett til du har sjekket ${toCheck === 1 ? "det" : "dem"}.`}
        </p>
      )}
      {!bookable && (
        // The first step can be taken here, also on a phone, where Oppsett asks for a larger screen (simulering
        // 2026-12-01: a personal trainer with only a phone got no further than this sentence)
        <section className="mb-4 space-y-3 rounded-2xl border bg-card p-6 text-sm text-foreground/75">
          <p className="font-medium text-foreground">Kundene kan ikke bestille noe ennå.</p>
          {treatments.length === 0 ? (
            <p>
              Legg inn {w.services} med priser først.{" "}
              <Link href="/admin/behandlinger/ny" className="font-medium underline underline-offset-2">
                Ny {w.service}
              </Link>
            </p>
          ) : (
            <form action={quickSetupBooking} className="space-y-2">
              <input type="hidden" name="fra" value="kalender" />
              <p>
                «Sett opp timebestilling» {allStaff.length === 0 ? `legger deg inn som ${w.staff} med arbeidstid mandag til fredag 09–17, og ` : ""}
                lager ett valg per pris, med varigheten som står i prisen («60 min»). Alt kan endres etterpå.
              </p>
              <button type="submit" className="h-10 rounded-full bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90">
                Sett opp timebestilling
              </button>
            </form>
          )}
          <p className="text-foreground/60">
            Flere {w.staffPlural}, {w.resources} og regler legges inn under <Link href="/admin/booking/oppsett" className="underline">Oppsett</Link>
            <span className="lg:hidden"> ({DESKTOP_NOTE.toLowerCase()})</span>.
          </p>
        </section>
      )}

      {staff.length === 0 ? null : view === "maned" ? (
        <MonthCalendar month={day.slice(0, 7)} bookings={bookings} colorOf={colorOf} nameOf={nameOf} today={today} />
      ) : week ? (
        <WeekView monday={monday} bookings={bookings} colorOf={colorOf} nameOf={nameOf} today={today} />
      ) : (
        <DayView day={day} staff={staff} periods={periods} bookings={bookings} absences={absences} colorOf={colorOf} />
      )}
    </div>
  );
}

interface WorkPeriod {
  key: string;
  staffId: number;
  startMin: number;
  endMin: number;
}

function DayView({
  day,
  staff,
  periods,
  bookings,
  absences,
  colorOf,
}: {
  day: string;
  staff: Staff[];
  periods: WorkPeriod[];
  bookings: CalendarBooking[];
  absences: Awaited<ReturnType<typeof listAbsences>>;
  colorOf: (id: number) => string;
}) {
  const dayStartUtc = osloToUtc(day, 0);
  const minuteOf = (d: Date) => Math.round((d.getTime() - dayStartUtc.getTime()) / 60_000);
  const todays = periods;
  // From the earliest start to the latest end of anyone working or booked, whole hours, 08–17 by default
  let start = Math.min(480, ...todays.map((h) => h.startMin), ...bookings.map((b) => minuteOf(b.startsAt)));
  let end = Math.max(1020, ...todays.map((h) => h.endMin), ...bookings.map((b) => minuteOf(b.blockedUntil)));
  start = Math.max(0, Math.floor(start / 60) * 60);
  end = Math.min(1440, Math.ceil(end / 60) * 60);
  const height = (end - start) * PX_PER_MIN;
  const y = (m: number) => (Math.min(Math.max(m, start), end) - start) * PX_PER_MIN;
  const marks = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);

  return (
    <div className="glass-kort rounded-[22px] overflow-x-auto">
      <div className="grid min-w-max" style={{ gridTemplateColumns: `3.5rem repeat(${staff.length}, minmax(11rem, 1fr))` }}>
        <div className="sticky left-0 z-10 border-b bg-card" />
        {staff.map((s) => (
          <div key={s.id} className="flex items-center gap-2 border-b border-l px-3 py-2 text-sm font-medium">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorOf(s.id) }} aria-hidden />
            {s.name}
          </div>
        ))}

        <div className="relative sticky left-0 z-10 bg-card" style={{ height }}>
          {marks.map((m) => (
            <span key={m} className="absolute right-2 -translate-y-1/2 text-xs text-foreground/55" style={{ top: y(m) }}>
              {formatMinutes(m)}
            </span>
          ))}
        </div>
        {staff.map((s) => (
          <div key={s.id} className="relative border-l bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgba(0,0,0,0.035)_6px,rgba(0,0,0,0.035)_12px)]" style={{ height }}>
            {todays
              .filter((h) => h.staffId === s.id)
              .map((h) => (
                <div key={h.key} className="absolute inset-x-0 bg-card" style={{ top: y(h.startMin), height: y(h.endMin) - y(h.startMin) }} aria-hidden />
              ))}
            {marks.map((m) => (
              <div key={m} className="absolute inset-x-0 border-t border-foreground/[0.06]" style={{ top: y(m) }} aria-hidden />
            ))}
            {absences
              .filter((a) => a.staffId === s.id)
              .map((a) => (
                <div
                  key={a.id}
                  className="absolute inset-x-1 rounded-lg border border-dashed border-foreground/20 bg-secondary/80 px-2 py-1 text-xs text-foreground/65"
                  style={{ top: y(minuteOf(a.startsAt)), height: Math.max(18, y(minuteOf(a.endsAt)) - y(minuteOf(a.startsAt))) }}
                >
                  {a.reason || "Fravær"}
                </div>
              ))}
            {bookings
              .filter((b) => b.staffId === s.id)
              .map((b) => {
                const top = y(minuteOf(b.startsAt));
                const h = y(minuteOf(b.endsAt)) - top;
                const buffer = y(minuteOf(b.blockedUntil)) - y(minuteOf(b.endsAt));
                const look = blockStyle(b, colorOf(s.id));
                return (
                  <Link
                    key={b.id}
                    href={`/admin/booking/time/${b.id}`}
                    className={cn("absolute inset-x-1 overflow-hidden rounded-lg border-l-4 border px-2 py-1 text-xs leading-tight shadow-sm hover:z-10 hover:shadow-md", look.className)}
                    style={{ top, height: Math.max(22, h), ...look.style }}
                  >
                    <span className="block font-medium">
                      {clock(b.startsAt)}–{clock(b.endsAt)} {b.customerName}
                    </span>
                    <span className="block truncate">{b.serviceName}</span>
                    {b.status !== "confirmed" && <span className="block italic">{STATUS_LABEL[b.status]}</span>}
                    {buffer > 0 && <span className="sr-only">, pluss {Math.round(buffer / PX_PER_MIN)} minutter pause</span>}
                  </Link>
                );
              })}
            {bookings
              .filter((b) => b.staffId === s.id && b.blockedUntil > b.endsAt)
              .map((b) => (
                <div
                  key={`p${b.id}`}
                  className="absolute inset-x-1 rounded-b-lg bg-foreground/[0.06]"
                  style={{ top: y(minuteOf(b.endsAt)), height: y(minuteOf(b.blockedUntil)) - y(minuteOf(b.endsAt)) }}
                  aria-hidden
                />
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function WeekView({
  monday,
  bookings,
  colorOf,
  nameOf,
  today,
}: {
  monday: string;
  bookings: CalendarBooking[];
  colorOf: (id: number) => string;
  nameOf: (id: number) => string;
  today: string;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {days.map((d) => {
        const list = bookings.filter((b) => osloParts(b.startsAt).date === d);
        return (
          <section key={d} aria-label={shortDay.format(asDate(d))} className="glass-kort rounded-[22px] min-h-32 p-2">
            <Link href={`/admin/booking?dag=${d}`} className={cn("mb-2 block rounded-lg px-2 py-1 text-sm font-medium first-letter:uppercase hover:bg-secondary", d === today && "bg-secondary")}>
              {shortDay.format(asDate(d))}
            </Link>
            {list.length === 0 ? (
              <p className="px-2 text-xs text-foreground/50">Ingen timer</p>
            ) : (
              <ul className="space-y-1.5">
                {list.map((b) => {
                  const look = blockStyle(b, colorOf(b.staffId));
                  return (
                    <li key={b.id}>
                      <Link href={`/admin/booking/time/${b.id}`} className={cn("block rounded-lg border border-l-4 px-2 py-1 text-xs leading-tight hover:shadow-sm", look.className)} style={look.style}>
                        <span className="block font-medium">
                          {clock(b.startsAt)} {b.customerName}
                        </span>
                        <span className="block truncate">{b.serviceName}</span>
                        <span className="block truncate text-foreground/60">
                          {nameOf(b.staffId)}
                          {b.status !== "confirmed" && ` · ${STATUS_LABEL[b.status]}`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * The month (Ryan 2026-11-30): a calendar with up to three bookings a day in the colour of the one who has
 * them, and how many more. A day opens the day view, a booking the booking. On a phone, the days with bookings
 * as a list.
 */
function MonthCalendar({
  month,
  bookings,
  colorOf,
  nameOf,
  today,
}: {
  month: string;
  bookings: CalendarBooking[];
  colorOf: (id: number) => string;
  nameOf: (id: number) => string;
  today: string;
}) {
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const start = addDays(first, 1 - weekdayOf(first));
  const end = addDays(last, 7 - weekdayOf(last));
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const byDay = new Map<string, CalendarBooking[]>();
  for (const b of bookings) {
    const d = osloParts(b.startsAt).date;
    byDay.set(d, [...(byDay.get(d) ?? []), b]);
  }
  const inMonth = (d: string) => d >= first && d <= last;
  const count = days.filter(inMonth).reduce((n, d) => n + (byDay.get(d)?.length ?? 0), 0);
  const SHOWN = 3;

  return (
    <div>
      <p className="mb-3 text-sm text-foreground/70">{count === 0 ? "Ingen timer denne måneden." : `${count} ${count === 1 ? "time" : "timer"} denne måneden`}</p>
      <div className="glass-kort hidden overflow-hidden rounded-[22px] sm:block">
        <div className="grid grid-cols-7 border-b text-xs font-medium text-foreground/60">
          {WEEKDAY_SHORT.map((w) => (
            <div key={w} className="px-2 py-2">
              {w}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 border-b last:border-b-0">
            {week.map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <div key={d} className={cn("min-h-[6.5rem] border-r p-1.5 last:border-r-0", !inMonth(d) && "bg-foreground/[0.025]")}>
                  <Link
                    href={`/admin/booking?dag=${d}`}
                    aria-label={`${longDay.format(asDate(d))}: ${list.length ? `${list.length} ${list.length === 1 ? "time" : "timer"}` : "ingen timer"}. Åpne dagen.`}
                    className={cn(
                      "inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs tabular-nums hover:bg-secondary",
                      d === today ? "bg-[#282118] font-semibold text-white hover:bg-[#282118]" : inMonth(d) ? "text-foreground/75" : "text-foreground/35"
                    )}
                  >
                    {Number(d.slice(8))}
                  </Link>
                  <ul className="mt-1 space-y-0.5">
                    {list.slice(0, SHOWN).map((b) => {
                      const look = blockStyle(b, colorOf(b.staffId));
                      return (
                        <li key={b.id}>
                          <Link
                            href={`/admin/booking/time/${b.id}`}
                            title={`${clock(b.startsAt)} ${b.customerName}, ${b.serviceName}, ${nameOf(b.staffId)}${b.status !== "confirmed" ? ` · ${STATUS_LABEL[b.status]}` : ""}`}
                            className={cn("block truncate rounded-md border border-l-[3px] px-1.5 py-0.5 text-[11px] leading-tight hover:shadow-sm", look.className)}
                            style={look.style}
                          >
                            <span className="tabular-nums">{clock(b.startsAt)}</span> {b.customerName}
                          </Link>
                        </li>
                      );
                    })}
                    {list.length > SHOWN && (
                      <li>
                        <Link href={`/admin/booking?dag=${d}`} className="block rounded-md px-1.5 text-[11px] font-medium text-foreground/65 hover:text-foreground">
                          +{list.length - SHOWN} til
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* On a phone: the days with bookings */}
      <ul className="glass-kort divide-y overflow-hidden rounded-[22px] sm:hidden">
        {days.filter(inMonth).map((d) => {
          const list = byDay.get(d) ?? [];
          if (!list.length) return null;
          return (
            <li key={d}>
              <Link href={`/admin/booking?dag=${d}`} className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60">
                <span className={cn("w-24 shrink-0 text-sm first-letter:uppercase", d === today && "font-semibold")}>{shortDay.format(asDate(d))}</span>
                <span className="min-w-0 flex-1 space-y-0.5 text-sm">
                  {list.slice(0, SHOWN).map((b) => (
                    <span key={b.id} className="flex items-center gap-1.5 truncate">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: colorOf(b.staffId) }} aria-hidden />
                      <span className="tabular-nums">{clock(b.startsAt)}</span> <span className="truncate">{b.customerName}</span>
                    </span>
                  ))}
                  {list.length > SHOWN && <span className="block text-xs text-foreground/60">+{list.length - SHOWN} til</span>}
                </span>
              </Link>
            </li>
          );
        })}
        {count === 0 && <li className="px-4 py-6 text-center text-sm text-foreground/60">Ingen timer denne måneden.</li>}
      </ul>
    </div>
  );
}
