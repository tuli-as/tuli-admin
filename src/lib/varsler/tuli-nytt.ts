// «Nytt fra Tuli»: news from Tuli to every business, shown in the notifications in the admin (Ryan
// 2026-11-27). Written here by hand, newest first. Only what is true in the platform today (no plans
// presented as done). An entry shows for VARSEL_DAGER after its date, and only to a business that was
// there on that day (simulering 2026-11-29: a business made on the 29th got news dated the 27th).

export interface TuliNytt {
  /** Unique, never reused (the notification's id) */
  id: string;
  /** The day it was published, YYYY-MM-DD */
  date: string;
  title: string;
  text: string;
  /** A page in the admin it is about */
  href?: string;
}

export const TULI_NYTT: TuliNytt[] = [
  {
    id: "varsler",
    date: "2026-11-27",
    title: "Varsler i admin",
    text: "Her ser du nye ordrer, timer, gavekort og kunder, og nytt fra Tuli.",
  },
];

/** The day in Oslo, YYYY-MM-DD */
const osloDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(d);

/** The news a business sees: published by today, since `since`, and not before the business was made */
export function tuliNyttFor(now: Date, since: Date, businessCreated?: Date | null): TuliNytt[] {
  const today = osloDay(now);
  const first = businessCreated ? osloDay(businessCreated) : "";
  return TULI_NYTT.filter((n) => n.date <= today && n.date >= first && Date.parse(`${n.date}T12:00:00Z`) >= since.getTime());
}
