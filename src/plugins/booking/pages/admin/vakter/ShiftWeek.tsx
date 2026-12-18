"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Coffee, Loader2, Plus, X } from "lucide-react";
import { saveShiftWeek } from "../oppsett/actions";
import type { FormState } from "@/lib/form-state";
import TimePicker from "./TimePicker";

// One week of shifts (a clinic, 2026-11-30), made easy to set up (Ryan: «Vi må gjøre det mere brukervennlig å sette
// opp vaktene sine»): a switch per day, start and end picked in TimePicker.tsx, the usual shift
// filled in with one tap, breaks as their own rows inside the shift, a small timeline with the bookings, and a warning before saving
// when a booking falls outside. The server gets the same «10:00-16:00, …» text per day as before.

export interface Period {
  startMin: number;
  endMin: number;
}

export interface ShiftDay {
  date: string;
  /** «Man. 30. nov.» */
  label: string;
  periods: Period[];
  past: boolean;
  today: boolean;
  /** Bookings that keep the time this day, in Oslo minutes */
  booked: Period[];
}

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const hours = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} t ${rest} min` : `${h} t`;
};

const text = (periods: Period[]) => periods.map((p) => `${clock(p.startMin)}-${clock(p.endMin)}`).join(", ");

/**
 * A working day as people think of it (Ryan 2026-11-30: «Den legge til pause delen gir ikke helt mening»): one
 * shift from start to end, and breaks inside it. Saved as the periods between the breaks, as before.
 */
interface Day {
  start: number;
  end: number;
  pauses: Period[];
}

/** Saved periods → the day: from the first start to the last end, the gaps between them as breaks */
function toDay(periods: Period[]): Day | null {
  if (!periods.length) return null;
  const sorted = [...periods].sort((a, b) => a.startMin - b.startMin);
  const pauses = sorted.slice(1).map((p, i) => ({ startMin: sorted[i].endMin, endMin: p.startMin }));
  return { start: sorted[0].startMin, end: sorted[sorted.length - 1].endMin, pauses };
}

/** The day → the periods to save: the shift cut at each break */
function toPeriods(day: Day | null): Period[] {
  if (!day) return [];
  const out: Period[] = [];
  let from = day.start;
  for (const p of [...day.pauses].sort((a, b) => a.startMin - b.startMin)) {
    out.push({ startMin: from, endMin: p.startMin });
    from = p.endMin;
  }
  out.push({ startMin: from, endMin: day.end });
  return out;
}

/** What is wrong with a day; empty when fine */
function problem(day: Day | null): string {
  if (!day) return "";
  if (day.end <= day.start) return "Vakten må slutte etter at den starter.";
  const sorted = [...day.pauses].sort((a, b) => a.startMin - b.startMin);
  for (const [i, p] of sorted.entries()) {
    if (p.endMin <= p.startMin) return "Pausen må slutte etter at den starter.";
    if (p.startMin <= day.start || p.endMin >= day.end) return "Pausen må ligge inne i vakten.";
    if (i > 0 && p.startMin < sorted[i - 1].endMin) return "Pausene overlapper.";
  }
  return "";
}

/** A new 30-minute break in the middle of the longest stretch without one; null when no stretch is long enough */
function newPause(day: Day): Period | null {
  const stretches = toPeriods(day).filter((p) => p.endMin - p.startMin >= 90);
  if (!stretches.length) return null;
  const longest = stretches.sort((a, b) => b.endMin - b.startMin - (a.endMin - a.startMin))[0];
  const start = Math.round(((longest.startMin + longest.endMin) / 2 - 15) / 15) * 15;
  return { startMin: start, endMin: start + 30 };
}

const outside = (b: Period, periods: Period[]) => !periods.some((p) => p.startMin <= b.startMin && b.endMin <= p.endMin);

export default function ShiftWeek({
  staffId,
  monday,
  days,
  usual,
  copied = false,
}: {
  staffId: number;
  monday: string;
  days: ShiftDay[];
  usual: Period;
  /** Filled in from last week and not saved yet (simulering 2026-12-01: it said «Alt er lagret», and the week stayed empty) */
  copied?: boolean;
}) {
  const initial = useMemo(() => Object.fromEntries(days.map((d) => [d.date, toDay(d.periods)])), [days]);
  const [week, setWeek] = useState<Record<string, Day | null>>(initial);
  const periodsOf = (w: Record<string, Day | null>) => JSON.stringify(days.map((d) => toPeriods(w[d.date] ?? null)));
  const [saved, setSaved] = useState(() => (copied ? "" : periodsOf(initial)));
  const [state, action, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveShiftWeek(prev, formData);
    if (!result.error) setSaved(String(formData.get("all")));
    return result;
  }, {});
  const current = periodsOf(week);
  const dirty = current !== saved;

  // Leaving with changes that are not saved asks first
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (date: string, day: Day | null) => setWeek((w) => ({ ...w, [date]: day }));
  const worked = days.filter((d) => week[d.date]).length;
  const total = days.reduce((n, d) => n + toPeriods(week[d.date] ?? null).reduce((m, p) => m + Math.max(0, p.endMin - p.startMin), 0), 0);
  const invalid = days.some((d) => problem(week[d.date] ?? null));

  // The timeline: 07–21, wider when a shift or booking goes outside it
  const span = useMemo(() => {
    const marks = [...Object.values(week).flatMap((d) => (d ? [{ startMin: d.start, endMin: d.end }] : [])), ...days.flatMap((d) => d.booked)];
    const from = Math.min(7 * 60, ...marks.map((p) => p.startMin));
    const to = Math.max(21 * 60, ...marks.map((p) => p.endMin));
    return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 };
  }, [week, days]);
  const pos = (m: number) => `${((Math.min(Math.max(m, span.from), span.to) - span.from) / (span.to - span.from)) * 100}%`;

  return (
    <form action={action}>
      <input type="hidden" name="staffId" value={staffId} />
      <input type="hidden" name="week" value={monday} />
      <input type="hidden" name="all" value={current} />
      {days.map((d) => (
        <input key={d.date} type="hidden" name={`shift_${d.date}`} value={text(toPeriods(week[d.date] ?? null))} />
      ))}

      <p className="mb-3 text-sm text-foreground/70">
        {worked === 0 ? "Fri hele uken." : `${worked} ${worked === 1 ? "dag" : "dager"} · ${hours(total)} uten pauser`}
      </p>

      <ul className="divide-y rounded-2xl border bg-card/60">
        {days.map((d) => {
          const day = week[d.date] ?? null;
          const periods = toPeriods(day);
          const error = problem(day);
          const stray = day ? d.booked.filter((b) => outside(b, periods)) : d.booked;
          const extra = day ? newPause(day) : null;
          return (
            <li key={d.date} className={`px-4 py-3.5 ${d.past ? "opacity-60" : ""}`}>
              <div className="flex items-center gap-3">
                <span className={`min-w-0 flex-1 first-letter:uppercase ${d.today ? "font-semibold" : ""}`}>
                  {d.label}
                  {d.today && <span className="ml-2 rounded-full bg-[#FFEC9E] px-2 py-0.5 text-xs font-medium text-[#3d3200]">I dag</span>}
                </span>
                {!day && <span className="text-sm text-foreground/55">Fri</span>}
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(day)}
                  aria-label={`${d.label}: ${day ? "jobber" : "fri"}`}
                  onClick={() => set(d.date, day ? null : { start: usual.startMin, end: usual.endMin, pauses: [] })}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${day ? "bg-[#287351]" : "bg-foreground/20"}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${day ? "translate-x-5" : ""}`} />
                </button>
              </div>

              {day && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-sm text-foreground/65">Vakt</span>
                    <TimePicker label={`${d.label}, vakten starter`} value={day.start} onChange={(v) => set(d.date, { ...day, start: v })} />
                    <span className="text-foreground/50" aria-hidden>
                      –
                    </span>
                    <TimePicker label={`${d.label}, vakten slutter`} value={day.end} onChange={(v) => set(d.date, { ...day, end: v })} />
                  </div>
                  {day.pauses.map((p, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="flex w-14 shrink-0 items-center gap-1 text-sm text-foreground/65">
                        {/* Two hours or more between is time off between two shifts, not a break */}
                        {p.endMin - p.startMin >= 120 ? "Fri" : (<><Coffee className="h-3.5 w-3.5" aria-hidden /> Pause</>)}
                      </span>
                      <TimePicker
                        label={`${d.label}, pausen starter`}
                        value={p.startMin}
                       
                        muted
                        onChange={(v) => set(d.date, { ...day, pauses: day.pauses.map((x, j) => (j === i ? { ...x, startMin: v } : x)) })}
                      />
                      <span className="text-foreground/50" aria-hidden>
                        –
                      </span>
                      <TimePicker
                        label={`${d.label}, pausen slutter`}
                        value={p.endMin}
                       
                        muted
                        onChange={(v) => set(d.date, { ...day, pauses: day.pauses.map((x, j) => (j === i ? { ...x, endMin: v } : x)) })}
                      />
                      <button
                        type="button"
                        onClick={() => set(d.date, { ...day, pauses: day.pauses.filter((_, j) => j !== i) })}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground/55 hover:bg-secondary hover:text-foreground"
                        aria-label="Ta bort pausen"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {!error && (extra || day.end <= 22 * 60) && (
                    <div className="ml-14 flex flex-wrap gap-1">
                      {extra && (
                        <button
                          type="button"
                          onClick={() => set(d.date, { ...day, pauses: [...day.pauses, extra] })}
                          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-foreground/70 hover:bg-secondary hover:text-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden /> {day.pauses.length ? "Én pause til" : "Legg til pause"}
                        </button>
                      )}
                      {/* Two shifts the same day, 06–09 and 16–20 (simulering 2026-12-01, a personal trainer): the
                          time between is kept as time off, so the day is still one start, one end and the gaps */}
                      {day.end <= 22 * 60 && (
                        <button
                          type="button"
                          onClick={() => {
                            const start = Math.min(day.end + 60, 23 * 60);
                            set(d.date, { ...day, end: Math.min(start + 120, 24 * 60), pauses: [...day.pauses, { startMin: day.end, endMin: start }] });
                          }}
                          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-foreground/70 hover:bg-secondary hover:text-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden /> Én vakt til
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(day || d.booked.length > 0) && (
                <div className="relative mt-3 h-2 rounded-full bg-foreground/[0.07]" aria-hidden>
                  {periods.map((p, i) => (
                    <span key={i} className="absolute inset-y-0 rounded-full bg-[#287351]/35" style={{ left: pos(p.startMin), width: `calc(${pos(p.endMin)} - ${pos(p.startMin)})` }} />
                  ))}
                  {d.booked.map((b, i) => (
                    <span
                      key={`b${i}`}
                      className={`absolute -inset-y-0.5 rounded-full ${outside(b, periods) ? "bg-[#b45309]" : "bg-[#282118]"}`}
                      style={{ left: pos(b.startMin), width: `max(6px, calc(${pos(b.endMin)} - ${pos(b.startMin)}))` }}
                    />
                  ))}
                </div>
              )}
              {d.booked.length > 0 && (
                <p className="mt-1.5 text-xs text-foreground/60">
                  {d.booked.length === 1 ? "1 time bestilt" : `${d.booked.length} timer bestilt`}: {d.booked.map((b) => clock(b.startMin)).join(", ")}
                </p>
              )}
              {error && <p className="mt-1.5 text-sm text-destructive">{error}</p>}
              {!error && stray.length > 0 && (
                <p className="mt-1.5 flex items-start gap-1.5 text-sm text-[#b45309]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {stray.map((b) => clock(b.startMin)).join(", ")} ligger utenfor vakten{day?.pauses.length ? " eller i en pause" : ""}. Timen blir stående, så flytt den
                  eller endre vakten.
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {/* With changes to save it stays at the bottom of the window (above the tabs on a phone) while the week scrolls */}
      <div
        className={`z-10 mt-4 flex flex-wrap items-center gap-3 rounded-full border bg-card/95 py-2 pr-4 pl-2 backdrop-blur ${
          dirty ? "sticky bottom-[calc(var(--admin-faner)+0.75rem)] shadow-[0_12px_30px_-18px_rgba(0,0,0,0.4)]" : ""
        }`}
      >
        <button
          type="submit"
          disabled={pending || invalid || !dirty}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#287351] px-5 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Lagre vaktene
        </button>
        <span role="status" aria-live="polite" className="min-w-0 flex-1 text-sm">
          {state.error ? (
            <span className="text-destructive">{state.error}</span>
          ) : dirty ? (
            <span className="text-foreground/70">{invalid ? "Rett tidene som er markert." : "Endringene er ikke lagret."}</span>
          ) : state.ok ? (
            <span className="text-ok">{state.ok}</span>
          ) : (
            <span className="text-foreground/55">Alt er lagret.</span>
          )}
        </span>
      </div>
    </form>
  );
}
