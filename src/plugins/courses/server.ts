import { and, count, desc, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { VARSEL_PER_SLAG, type Varsel } from "@/lib/varsler/types";
import { definePluginServer } from "../define-server";

/** New sign-ups for courses, paid or free (docs/kurs.md) */
async function courseSignups(since: Date): Promise<Varsel[]> {
  const c = schema.courseSignups;
  const rows = await getDb()
    .select({ id: c.id, courseId: c.courseId, courseTitle: c.courseTitle, customerName: c.customerName, paidAt: c.paidAt })
    .from(c)
    .where(and(eq(c.status, "confirmed"), gte(c.paidAt, since)))
    .orderBy(desc(c.paidAt))
    .limit(VARSEL_PER_SLAG);
  return rows.map((r) => ({
    id: `kurs-${r.id}`,
    kind: "kurs",
    title: `Ny påmelding: ${r.courseTitle}`,
    text: r.customerName,
    at: (r.paidAt ?? new Date()).toISOString(),
    href: `/admin/kurs/${r.courseId}`,
  }));
}

export default definePluginServer({
  id: "courses",
  varsler: courseSignups,
  start: {
    // Published, as on Oversikt (readiness-data.ts): a course the customers cannot see is not done
    count: async () =>
      (await getDb().select({ n: count() }).from(schema.courses).where(eq(schema.courses.published, true)).catch(() => [{ n: 0 }]))[0]?.n ?? 0,
    // What a yoga studio or a course business lives on (simulering 2026-11-29, V6)
    steps: (courses) => [{ done: courses > 0, label: "Lag og publiser det første kurset", href: "/admin/kurs/ny" }],
  },
});
