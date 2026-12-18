import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { VARSEL_PER_SLAG, type Varsel } from "@/lib/varsler/types";
import { countBookingsToday } from "@/lib/admin/dashboard";
import { definePluginServer } from "../define-server";

const time = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

/** Bookings made lately (not those still held for payment), and those the customer cancelled */
async function bookings(since: Date): Promise<Varsel[]> {
  const b = schema.bookings;
  const rows = await getDb()
    .select({ id: b.id, serviceName: b.serviceName, customerName: b.customerName, startsAt: b.startsAt, createdAt: b.createdAt })
    .from(b)
    .where(and(inArray(b.status, ["confirmed", "completed", "no_show"]), gte(b.createdAt, since)))
    .orderBy(desc(b.createdAt))
    .limit(VARSEL_PER_SLAG);
  // Customers who cancelled on the web, as their own line (Ryan 2026-11-30: the clinic heard of it only in the app)
  const cancelled = await getDb()
    .select({ id: b.id, serviceName: b.serviceName, customerName: b.customerName, startsAt: b.startsAt, cancelledAt: b.cancelledAt })
    .from(b)
    .where(and(eq(b.status, "cancelled"), eq(b.cancelledBy, "kunde"), gte(b.cancelledAt, since)))
    .orderBy(desc(b.cancelledAt))
    .limit(VARSEL_PER_SLAG);
  return [
    ...rows.map((r) => ({
      id: `time-${r.id}`,
      kind: "time" as const,
      title: `Ny time: ${r.serviceName}`,
      text: [r.customerName, time.format(r.startsAt)].filter(Boolean).join(" · "),
      at: r.createdAt.toISOString(),
      href: `/admin/booking/time/${r.id}`,
    })),
    ...cancelled.map((r) => ({
      id: `avbestilt-${r.id}`,
      kind: "time" as const,
      title: `Avbestilt: ${r.serviceName}`,
      text: [r.customerName, time.format(r.startsAt), "tiden er ledig igjen"].filter(Boolean).join(" · "),
      at: (r.cancelledAt ?? new Date()).toISOString(),
      href: `/admin/booking/time/${r.id}`,
    })),
  ];
}

export default definePluginServer({
  id: "booking",
  varsler: bookings,
  start: {
    count: async () => (await getDb().select({ n: count() }).from(schema.bookingServices))[0]?.n ?? 0,
    steps: (services) => [{ done: services > 0, label: "Sett opp timebestilling: hvem kundene bestiller hos, og hva", href: "/admin/booking/oppsett" }],
  },
  home: {
    // Where there is no shop: today's appointments
    waiting: {
      order: 2,
      count: countBookingsToday,
      card: (n) => ({ label: "Timer i dag", n, note: n ? "Se dagens timer" : "Ingen i dag", href: "/admin/booking" }),
    },
  },
});
