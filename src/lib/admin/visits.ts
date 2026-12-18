import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { osloToday } from "@/lib/admin/vat-report";
import { visitStats, type Range } from "@/lib/platform/stats";

// The business's own visit statistics (visit_stats, counted by /api/besok on every page): anonymous, no
// cookies, so every visitor is in it, unlike Google Analytics (Ryan 2026-11-27: Statistikk and Oversikt
// show these instead of Google's).

const shift = (day: string, by: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

/** The last `days` days up to today in Norway, and the same number of days before them */
export function rangeOf(days: number): Range {
  const to = osloToday();
  const from = shift(to, -(days - 1));
  return { from, to, prevFrom: shift(from, -days), prevTo: shift(from, -1) };
}

/**
 * The visits, and whether the period before is fully counted: the counting started on some day, and a
 * change against days before it would say nothing (+3 498 % for one business, Ryan 2026-11-27)
 */
export async function ownVisits(days: number) {
  const range = rangeOf(days);
  const [stats, first] = await Promise.all([
    visitStats(range),
    getDb().execute(sql`SELECT min(day)::text AS day FROM visit_stats`),
  ]);
  const since = (first.rows[0] as { day: string | null } | undefined)?.day ?? null;
  return { ...stats, comparable: Boolean(since && since <= range.prevFrom) };
}
