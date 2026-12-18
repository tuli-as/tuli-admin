import { addDays, osloToUtc, weekdayOf } from "@/lib/booking/time";

// The rules for courses (docs/kurs.md, Ryan 2026-11-28). Pure, so they can be tested and used anywhere.
//
// - enkelt: one evening; rekke: several sessions bought together; fast: a weekly class, one session at a time
// - pay when signing up; when it is full, a waitlist; a freed seat is offered to the first on it, by e-mail
// - participants cancel themselves until the deadline (cancelHours before it starts) and get the money back

export type Kind = "enkelt" | "rekke" | "fast";

/** A seat is counted on the course for a series, otherwise on the session */
export const seatsOnCourse = (kind: Kind) => kind === "rekke";

export function seatsLeft(capacity: number, taken: number): number {
  return Math.max(0, capacity - taken);
}

/** When the course or the session that was bought starts: the first session for a series */
export function startOf(kind: Kind, session: { startsAt: Date } | null, sessions: { startsAt: Date }[]): Date | null {
  if (!seatsOnCourse(kind)) return session?.startsAt ?? null;
  const first = [...sessions].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
  return first?.startsAt ?? null;
}

/** Whether the participant may still cancel with the money back */
export function canCancel(startsAt: Date | null, cancelHours: number, now = new Date()): boolean {
  if (!startsAt) return false;
  return startsAt.getTime() - now.getTime() >= cancelHours * 3_600_000;
}

/** The last moment to cancel with the money back */
export function cancelDeadline(startsAt: Date, cancelHours: number): Date {
  return new Date(startsAt.getTime() - cancelHours * 3_600_000);
}

/** Open for sign-up: published, not started, and a series only before its first session */
export function bookable(startsAt: Date | null, published: boolean, now = new Date()): boolean {
  return published && Boolean(startsAt) && startsAt!.getTime() > now.getTime();
}

/** A seat offered from the waitlist is kept for 24 hours, but never later than 2 hours before it starts */
export function offerExpiry(startsAt: Date, now = new Date()): Date | null {
  const latest = startsAt.getTime() - 2 * 3_600_000;
  if (latest <= now.getTime()) return null;
  return new Date(Math.min(now.getTime() + 24 * 3_600_000, latest));
}

export interface WeeklyRule {
  /** 1 = Monday … 7 = Sunday */
  weekday: number;
  /** Minutes after midnight, Oslo time */
  startMin: number;
  durationMin: number;
  /** YYYY-MM-DD, both included */
  from: string;
  to: string;
}

/** The sessions of a weekly class, in Oslo time (summer time included); at most a year of them */
export function weeklySessions(rule: WeeklyRule): { startsAt: Date; endsAt: Date }[] {
  const out: { startsAt: Date; endsAt: Date }[] = [];
  if (rule.weekday < 1 || rule.weekday > 7 || rule.durationMin <= 0 || rule.from > rule.to) return out;
  let day = rule.from;
  while (weekdayOf(day) !== rule.weekday) day = addDays(day, 1);
  for (let i = 0; day <= rule.to && i < 53; i++, day = addDays(day, 7)) {
    const startsAt = osloToUtc(day, rule.startMin);
    out.push({ startsAt, endsAt: new Date(startsAt.getTime() + rule.durationMin * 60_000) });
  }
  return out;
}

/** «drei-din-forste-kopp» from the title */
export function courseSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/æ/g, "ae")
      .replace(/ø/g, "o")
      .replace(/å/g, "a")
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "kurs"
  );
}
