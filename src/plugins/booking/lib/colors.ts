// The calendar colours of the staff (the same six as on the staff page in setup). Someone without a colour gets
// the next one not taken, so two people never look the same in the calendar or on Vakter (Ryan 2026-11-30).
// Safe to import in client components.

export const STAFF_COLORS = ["#B9A68C", "#8FA58A", "#8EA3B8", "#C4949A", "#A99CC4", "#C9A66B"];

export function staffColors(people: { id: number; color: string }[]): Map<number, string> {
  const out = new Map<number, string>();
  const used = new Set(people.map((p) => p.color).filter(Boolean));
  const free = STAFF_COLORS.filter((c) => !used.has(c));
  let i = 0;
  for (const p of people) out.set(p.id, p.color || (free.length ? free[i++ % free.length] : STAFF_COLORS[i++ % STAFF_COLORS.length]));
  return out;
}

/** «2026-12» moved by n months */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
