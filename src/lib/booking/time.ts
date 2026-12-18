// Oslo wall-clock time ↔ UTC instants, without a date library. Opening hours and closed days are
// Oslo times; bookings are stored as UTC instants. No server code here: tested with vitest and
// safe to import in client components.

export const TIME_ZONE = "Europe/Oslo";

const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The Oslo calendar date and clock time of an instant */
export function osloParts(instant: Date): { date: string; minutes: number; weekday: number } {
  const p = Object.fromEntries(parts.formatToParts(instant).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: weekdayOf(date) };
}

/** Minutes Oslo is ahead of UTC at this instant (60 in winter, 120 in summer) */
function offsetMinutes(instant: Date): number {
  const { date, minutes } = osloParts(instant);
  const asUtc = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  return Math.round((asUtc - Math.floor(instant.getTime() / 60_000) * 60_000) / 60_000);
}

/**
 * The instant at an Oslo date ("2027-01-10") and minutes after midnight. A time that does not exist
 * (the hour skipped when summer time starts) moves forward by the gap; an hour that happens twice
 * (when it ends) gives the first.
 */
export function osloToUtc(date: string, minutes: number): Date {
  const naive = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  // Try the offset before and after, and keep the one that reads back as the asked time
  const candidates = [offsetMinutes(new Date(naive - 3 * 3600_000)), offsetMinutes(new Date(naive + 3 * 3600_000))];
  for (const offset of [...new Set(candidates)].sort((a, b) => b - a)) {
    const instant = new Date(naive - offset * 60_000);
    const back = osloParts(instant);
    if (back.date === date && back.minutes === minutes) return instant;
  }
  // Skipped hour: the later offset gives the time just after the gap
  return new Date(naive - Math.min(...candidates) * 60_000);
}

/** 1 = Monday … 7 = Sunday, for a calendar date */
export function weekdayOf(date: string): number {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** The calendar date n days after an Oslo date */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "09:30" for 570 minutes */
export function formatMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** 570 for "09:30"; null when it is not a time */
export function parseTime(value: string | undefined | null): number | null {
  const m = /^([01]?\d|2[0-4]):([0-5]\d)$/.exec((value ?? "").trim());
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return minutes <= 1440 ? minutes : null;
}
