import Link from "@/components/admin/Link";
import { Coffee } from "lucide-react";
import { addDays, formatMinutes, weekdayOf } from "@/lib/booking/time";

// The month on Timebestilling → Vakter (Ryan 2026-11-30: «Kan vi gjøre det mulig å se vaktene for hele uka og
// måneden om man ønsker det»): one person's or everyone's shifts as a calendar, with breaks and bookings. A day
// opens its week for editing. On a phone, where seven columns are too narrow, the working days as a list.

export interface MonthPerson {
  id: number;
  name: string;
  color: string;
}

export interface MonthShift {
  staffId: number;
  day: string;
  startMin: number;
  endMin: number;
}

const WEEKDAYS = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"];
const listDay = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const noon = (date: string) => new Date(`${date}T12:00:00Z`);
const short = (m: number) => (m % 60 ? formatMinutes(m) : String(Math.floor(m / 60)).padStart(2, "0"));

/** One person's day: from the first start to the last end, and whether there are breaks */
function dayOf(shifts: MonthShift[]): { start: number; end: number; minutes: number; pauses: number } | null {
  if (!shifts.length) return null;
  const sorted = [...shifts].sort((a, b) => a.startMin - b.startMin);
  return {
    start: sorted[0].startMin,
    end: sorted[sorted.length - 1].endMin,
    minutes: sorted.reduce((n, s) => n + s.endMin - s.startMin, 0),
    pauses: sorted.length - 1,
  };
}

const hours = (m: number) => (m % 60 ? `${Math.floor(m / 60)} t ${m % 60} min` : `${m / 60} t`);

export default function MonthView({
  month,
  today,
  people,
  shifts,
  booked,
  weekHref,
}: {
  /** «2026-12» */
  month: string;
  today: string;
  /** The people shown: one, or everyone on «Egne vakter» */
  people: MonthPerson[];
  shifts: MonthShift[];
  /** Bookings per person and day: `${staffId}|${day}` → count */
  booked: Map<string, number>;
  /** The week editor for a day (and a person, when one is chosen) */
  weekHref: (day: string, staffId?: number) => string;
}) {
  const first = `${month}-01`;
  const gridStart = addDays(first, 1 - weekdayOf(first));
  const next = (() => {
    const [y, m] = month.split("-").map(Number);
    return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  })();
  const last = addDays(next, -1);
  const gridEnd = addDays(last, 7 - weekdayOf(last));
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const one = people.length === 1 ? people[0] : null;

  const shiftsOn = (day: string, staffId: number) => shifts.filter((s) => s.day === day && s.staffId === staffId);
  const inMonth = (d: string) => d >= first && d <= last;
  let worked = 0;
  let total = 0;
  for (const d of days.filter(inMonth)) {
    const any = people.map((p) => dayOf(shiftsOn(d, p.id))).filter(Boolean);
    if (any.length) worked++;
    total += any.reduce((n, x) => n + x!.minutes, 0);
  }

  return (
    <div>
      <p className="mb-3 text-sm text-foreground/70">
        {worked === 0
          ? "Ingen vakter denne måneden."
          : `${worked} ${worked === 1 ? "dag" : "dager"} med vakter · ${hours(total)}${one ? "" : " til sammen"} uten pauser`}
      </p>

      {!one && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Fargene">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} aria-hidden /> {p.name}
            </li>
          ))}
        </ul>
      )}

      {/* The calendar, from a tablet up */}
      <div className="hidden overflow-hidden rounded-2xl border bg-card/60 sm:block">
        <div className="grid grid-cols-7 border-b text-xs font-medium text-foreground/60">
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-2 py-2">
              {w}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 border-b last:border-b-0">
            {week.map((d) => {
              const rows = people.map((p) => ({ p, day: dayOf(shiftsOn(d, p.id)), n: booked.get(`${p.id}|${d}`) ?? 0 })).filter((r) => r.day || r.n);
              return (
                <Link
                  key={d}
                  href={weekHref(d, one?.id)}
                  aria-label={`${listDay.format(noon(d))}: ${rows.length ? rows.map((r) => (r.day ? `${r.p.name} ${formatMinutes(r.day.start)}–${formatMinutes(r.day.end)}` : `${r.p.name} fri`)).join(", ") : "ingen vakter"}. Åpne uken.`}
                  className={`group min-h-[5.5rem] border-r px-2 py-1.5 last:border-r-0 hover:bg-secondary/60 ${inMonth(d) ? "" : "bg-foreground/[0.025] text-foreground/40"}`}
                >
                  <span
                    className={`inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs tabular-nums ${d === today ? "bg-[#282118] font-semibold text-white" : "text-foreground/70"}`}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <span className="mt-1 block space-y-1">
                    {rows.map(({ p, day, n }) => (
                      <span key={p.id} className="block">
                        {day ? (
                          <span
                            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs tabular-nums"
                            style={{ backgroundColor: `${p.color}33` }}
                          >
                            {!one && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />}
                            {short(day.start)}–{short(day.end)}
                            {day.pauses > 0 && <Coffee className="h-3 w-3 shrink-0 text-foreground/50" aria-hidden />}
                          </span>
                        ) : null}
                        {n > 0 && (
                          <span className={`mt-0.5 block px-1.5 text-[11px] ${day ? "text-foreground/55" : "text-[#b45309]"}`}>
                            {n} bestilt
                            {!day && " · fri"}
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      {/* On a phone: the days with shifts or bookings, as a list */}
      <ul className="divide-y rounded-2xl border bg-card/60 sm:hidden">
        {days.filter(inMonth).map((d) => {
          const rows = people.map((p) => ({ p, day: dayOf(shiftsOn(d, p.id)), n: booked.get(`${p.id}|${d}`) ?? 0 })).filter((r) => r.day || r.n);
          if (!rows.length) return null;
          return (
            <li key={d}>
              <Link href={weekHref(d, one?.id)} className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60">
                <span className={`w-28 shrink-0 text-sm first-letter:uppercase ${d === today ? "font-semibold" : ""}`}>{listDay.format(noon(d)).replace(/ [a-zæøå]+$/, "")}</span>
                <span className="min-w-0 flex-1 space-y-1 text-sm">
                  {rows.map(({ p, day, n }) => (
                    <span key={p.id} className="flex flex-wrap items-center gap-x-2">
                      {!one && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />}
                      {!one && <span className="text-foreground/70">{p.name}</span>}
                      {day ? (
                        <span className="tabular-nums">
                          {formatMinutes(day.start)}–{formatMinutes(day.end)}
                          {day.pauses > 0 && <Coffee className="ml-1 inline h-3.5 w-3.5 text-foreground/50" aria-label="med pause" />}
                        </span>
                      ) : (
                        <span className="text-[#b45309]">fri</span>
                      )}
                      {n > 0 && <span className="text-xs text-foreground/55">{n} bestilt</span>}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
        {worked === 0 && <li className="px-4 py-6 text-center text-sm text-foreground/60">Ingen vakter denne måneden.</li>}
      </ul>
    </div>
  );
}
