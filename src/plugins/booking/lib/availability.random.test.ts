import { describe, expect, it } from "vitest";
import { durationFor, freeSlots, type AvailabilityInput, type Interval } from "./availability";
import { addDays, osloParts, osloToUtc, weekdayOf } from "@/lib/booking/time";

// Many random setups at once (Ryan 2026-12-01: «simulere mange oppsett fra forskjellige bedrifter … om den er
// robust»): staff on weekly hours or shifts, own lengths, breaks, absences, bookings, rooms, closed days and
// summer time. Every time offered is checked against the rules written out a second way, and every time
// the rules allow is checked to be offered.

/** A small seeded generator, so a failure can be run again with the same seed */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Weeks in winter, summer, and the two weeks the clocks change (28 March and 31 October 2027)
const STARTS = ["2027-01-11", "2027-06-14", "2027-03-25", "2027-10-28"];

function randomSetup(seed: number): AvailabilityInput {
  const r = rng(seed);
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const pick = <T,>(xs: T[]) => xs[int(0, xs.length - 1)];
  const fromDate = pick(STARTS);
  const toDate = addDays(fromDate, int(0, 6));
  const days: string[] = [];
  for (let d = fromDate; d <= toDate; d = addDays(d, 1)) days.push(d);
  const durationMin = pick([5, 15, 20, 30, 45, 60, 75, 90, 120, 150, 240, 420]);
  const stepMin = pick([5, 10, 15, 30]);
  // A working period, sometimes split by a break, on the quarter or at odd minutes
  const periods = () => {
    const start = int(0, 20) * 60 + pick([0, 0, 15, 30, 45, 7]);
    const end = Math.min(24 * 60, start + int(1, 12) * 60 + pick([0, 30, 13]));
    if (r() < 0.4 && end - start > 120) {
      const pause = start + int(1, Math.floor((end - start) / 60) - 1) * 60;
      return [
        { startMin: start, endMin: pause },
        { startMin: pause + pick([15, 30, 45]), endMin: end },
      ].filter((p) => p.endMin > p.startMin);
    }
    return [{ startMin: start, endMin: end }];
  };
  const staff: AvailabilityInput["staff"] = [];
  const busy = new Map<number, Interval[]>();
  const n = int(1, 4);
  for (let id = 1; id <= n; id++) {
    const onShifts = r() < 0.5;
    const hours = onShifts ? [] : [0, 1, 2, 3, 4, 5, 6].filter(() => r() < 0.7).flatMap((weekday) => periods().map((p) => ({ weekday, ...p })));
    const shifts = onShifts ? days.filter(() => r() < 0.6).flatMap((day) => periods().map((p) => ({ day, ...p }))) : undefined;
    staff.push({ id, hours, shifts, durationMin: r() < 0.3 ? durationMin + pick([-15, 15, 30]) : undefined });
    const taken: Interval[] = [];
    for (let k = int(0, 6); k > 0; k--) {
      const start = osloToUtc(pick(days), int(6, 20) * 60 + pick([0, 15, 30, 45]));
      taken.push({ start, end: new Date(start.getTime() + pick([15, 30, 60, 90, 480]) * 60_000) });
    }
    busy.set(id, taken);
  }
  for (const s of staff) if (s.durationMin !== undefined && s.durationMin <= 0) s.durationMin = undefined;
  const requirements: AvailabilityInput["requirements"] = [];
  for (let kind = int(0, 2); kind > 0; kind--) {
    const resources = [];
    for (let rid = int(1, 2); rid > 0; rid--) {
      const taken: Interval[] = [];
      for (let k = int(0, 5); k > 0; k--) {
        const start = osloToUtc(pick(days), int(6, 20) * 60 + pick([0, 30]));
        taken.push({ start, end: new Date(start.getTime() + pick([30, 60, 120]) * 60_000) });
      }
      resources.push({ id: kind * 10 + rid, busy: taken });
    }
    requirements.push({ kind: `k${kind}`, resources });
  }
  return {
    fromDate,
    toDate,
    durationMin,
    bufferMin: pick([0, 0, 5, 10, 15]),
    staff,
    busy,
    requirements,
    closedDays: new Set(days.filter(() => r() < 0.15)),
    earliest: osloToUtc(fromDate, r() < 0.5 ? 0 : int(8, 16) * 60),
    stepMin,
  };
}

const overlaps = (a: Interval, start: Date, end: Date) => a.start.getTime() < end.getTime() && start.getTime() < a.end.getTime();

/** The person's working periods on a date */
function periodsOn(member: AvailabilityInput["staff"][number], date: string) {
  return member.shifts ? member.shifts.filter((p) => p.day === date) : member.hours.filter((p) => p.weekday === weekdayOf(date));
}

/** Whether this person can take the treatment starting at these Oslo minutes, by the rules written out */
function allowed(input: AvailabilityInput, member: AvailabilityInput["staff"][number], date: string, minutes: number): boolean {
  if (input.closedDays.has(date)) return false;
  const duration = durationFor(input, member.id);
  // Starts on the step from the start of a period, and ends inside it
  if (!periodsOn(member, date).some((p) => minutes >= p.startMin && (minutes - p.startMin) % input.stepMin === 0 && minutes + duration <= p.endMin)) return false;
  const start = osloToUtc(date, minutes);
  const parts = osloParts(start);
  // Summer time: a start in the hour that is skipped is not a real time
  if (parts.minutes !== minutes || parts.date !== date) return false;
  if (start < input.earliest) return false;
  const end = new Date(start.getTime() + (duration + input.bufferMin) * 60_000);
  if ((input.busy.get(member.id) ?? []).some((b) => overlaps(b, start, end))) return false;
  return input.requirements.every((req) => req.resources.some((res) => !res.busy.some((b) => overlaps(b, start, end))));
}

describe("freeSlots with random setups", () => {
  it("offers exactly the times the rules allow, in 600 setups", () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= 600 && wrong.length < 5; seed++) {
      const input = randomSetup(seed);
      const slots = freeSlots(input);
      const offered = new Set<string>();
      let last = -Infinity;
      for (const slot of slots) {
        // In time order, and the date and minutes match the instant
        if (slot.start.getTime() <= last) wrong.push(`seed ${seed}: ${slot.date} ${slot.minutes} out of order`);
        last = slot.start.getTime();
        const parts = osloParts(slot.start);
        if (parts.date !== slot.date || parts.minutes !== slot.minutes) wrong.push(`seed ${seed}: ${slot.date} ${slot.minutes} reads back as ${parts.date} ${parts.minutes}`);
        for (const id of slot.staffIds) {
          const member = input.staff.find((s) => s.id === id)!;
          if (!allowed(input, member, slot.date, slot.minutes)) wrong.push(`seed ${seed}: ${slot.date} ${slot.minutes} staff ${id} offered but not allowed`);
          offered.add(`${slot.date}|${slot.minutes}|${id}`);
        }
      }
      // Nothing allowed is left out: every minute of the day where the person works
      for (let date = input.fromDate; date <= input.toDate; date = addDays(date, 1)) {
        for (const member of input.staff) {
          const minutes = new Set(periodsOn(member, date).flatMap((p) => Array.from({ length: p.endMin - p.startMin }, (_, i) => p.startMin + i)));
          for (const m of minutes) {
            if (allowed(input, member, date, m) && !offered.has(`${date}|${m}|${member.id}`)) wrong.push(`seed ${seed}: ${date} ${m} staff ${member.id} allowed but not offered`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 60_000);
});
