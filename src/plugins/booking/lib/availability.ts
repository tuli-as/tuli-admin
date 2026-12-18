// Free start times for a service. A pure function, so it can be tested and reasoned about: the
// caller loads the staff, hours, absences, closed days, bookings and resources for the days asked
// for (src/plugins/booking/lib/data.ts) and passes them in. The database's exclusion constraints are the
// final guard against double booking; this only decides what to offer.

import { addDays, osloParts, osloToUtc, weekdayOf } from "@/lib/booking/time";

export interface Interval {
  start: Date;
  end: Date;
}

export interface AvailabilityInput {
  /** Oslo dates to look at, inclusive */
  fromDate: string;
  toDate: string;
  durationMin: number;
  bufferMin: number;
  /**
   * Staff who perform the service (already filtered to active staff). `shifts` is given for staff on
   * «vakter»: then only those dates and times count, and the weekly hours are not used.
   */
  staff: {
    id: number;
    hours: { weekday: number; startMin: number; endMin: number }[];
    shifts?: { day: string; startMin: number; endMin: number }[];
    /** This person's own length of the service; otherwise durationMin */
    durationMin?: number;
  }[];
  /** Time each member of staff is taken: absences and bookings that are not cancelled (until blockedUntil) */
  busy: Map<number, Interval[]>;
  /** The resource kinds the service needs, and for each kind the resources and when each is taken */
  requirements: { kind: string; resources: { id: number; busy: Interval[] }[] }[];
  closedDays: Set<string>;
  /** Earliest start offered (now + minimum notice) */
  earliest: Date;
  /** Minutes between offered start times (15) */
  stepMin: number;
}

export interface Slot {
  start: Date;
  /** Oslo date and minutes, for grouping in the page */
  date: string;
  minutes: number;
  /** Staff free at this time, in the order given */
  staffIds: number[];
}

const overlaps = (a: Interval, start: Date, end: Date) => a.start < end && start < a.end;
const isFree = (busy: Interval[] | undefined, start: Date, end: Date) => !busy?.some((b) => overlaps(b, start, end));

/** The length of the treatment with this member of staff */
export function durationFor(input: Pick<AvailabilityInput, "durationMin" | "staff">, staffId: number): number {
  return input.staff.find((s) => s.id === staffId)?.durationMin ?? input.durationMin;
}

/** Every start time where at least one member of staff and one resource of each needed kind are free */
export function freeSlots(input: AvailabilityInput): Slot[] {
  const { bufferMin, stepMin } = input;
  const slots: Slot[] = [];
  for (let date = input.fromDate; date <= input.toDate; date = addDays(date, 1)) {
    if (input.closedDays.has(date)) continue;
    const weekday = weekdayOf(date);
    // Minutes of the day where anyone works, stepped from the start of each working period
    const starts = new Map<number, number[]>();
    for (const member of input.staff) {
      const duration = member.durationMin ?? input.durationMin;
      const periods = member.shifts ? member.shifts.filter((p) => p.day === date) : member.hours.filter((p) => p.weekday === weekday);
      for (const period of periods) {
        // The treatment itself must end inside working hours; the buffer may run past it
        for (let m = period.startMin; m + duration <= period.endMin; m += stepMin) {
          const list = starts.get(m) ?? [];
          if (!list.includes(member.id)) list.push(member.id);
          starts.set(m, list);
        }
      }
    }
    for (const minutes of [...starts.keys()].sort((a, b) => a - b)) {
      const start = osloToUtc(date, minutes);
      if (start < input.earliest) continue;
      // Summer time: a start in the skipped hour reads back as another time; skip it
      if (osloParts(start).minutes !== minutes) continue;
      // Each person's own length decides when the time and the rooms and machines must be free until
      const staffIds = input.staff
        .map((s) => s.id)
        .filter((id) => {
          if (!starts.get(minutes)!.includes(id)) return false;
          const end = new Date(start.getTime() + (durationFor(input, id) + bufferMin) * 60_000);
          return isFree(input.busy.get(id), start, end) && input.requirements.every((req) => req.resources.some((r) => isFree(r.busy, start, end)));
        });
      if (staffIds.length) slots.push({ start, date, minutes, staffIds });
    }
  }
  return slots;
}

/** For each needed kind, the first free resource at this time; null when one kind has none free */
export function pickResources(requirements: AvailabilityInput["requirements"], start: Date, end: Date): number[] | null {
  const picked: number[] = [];
  for (const req of requirements) {
    const free = req.resources.find((r) => isFree(r.busy, start, end));
    if (!free) return null;
    picked.push(free.id);
  }
  return picked;
}
