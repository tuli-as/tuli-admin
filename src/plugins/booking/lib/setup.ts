import "server-only";
import { and, asc, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { addDays, osloParts, osloToUtc } from "@/lib/booking/time";
import { getDb, schema } from "@/db";

export { firstDuration } from "./duration";

// What Admin → Booking → Oppsett shows: staff, their hours and services, rooms and machines,
// bookable services per treatment, and closed days.

export type Staff = typeof schema.staff.$inferSelect;
export type StaffHour = typeof schema.staffHours.$inferSelect;
export type Resource = typeof schema.resources.$inferSelect;
export type BookingService = typeof schema.bookingServices.$inferSelect;

export async function listStaff(): Promise<Staff[]> {
  return getDb().select().from(schema.staff).orderBy(asc(schema.staff.position), asc(schema.staff.name));
}

/**
 * Bookings still to come with one member of staff, for the warning when the person is taken out of use
 * (simulering 2026-12-01: a booking stayed with someone inactive, and neither the business nor the customer knew)
 */
export async function upcomingBookingsFor(staffId: number) {
  const b = schema.bookings;
  return getDb()
    .select({ id: b.id, startsAt: b.startsAt, customerName: b.customerName, serviceName: b.serviceName })
    .from(b)
    .where(and(eq(b.staffId, staffId), gte(b.startsAt, new Date()), inArray(b.status, ["confirmed", "held"])))
    .orderBy(asc(b.startsAt));
}

export async function getStaffMember(id: number) {
  const db = getDb();
  const [member] = await db.select().from(schema.staff).where(eq(schema.staff.id, id));
  if (!member) return null;
  const [hours, services, absences] = await Promise.all([
    db.select().from(schema.staffHours).where(eq(schema.staffHours.staffId, id)).orderBy(asc(schema.staffHours.weekday), asc(schema.staffHours.startMin)),
    db.select({ serviceId: schema.staffServices.serviceId }).from(schema.staffServices).where(eq(schema.staffServices.staffId, id)),
    db
      .select()
      .from(schema.staffAbsences)
      .where(and(eq(schema.staffAbsences.staffId, id), gte(schema.staffAbsences.endsAt, new Date())))
      .orderBy(asc(schema.staffAbsences.startsAt)),
  ]);
  return { member, hours, serviceIds: services.map((s) => s.serviceId), absences };
}

export async function listResources(): Promise<Resource[]> {
  return getDb().select().from(schema.resources).orderBy(asc(schema.resources.kind), asc(schema.resources.position), asc(schema.resources.name));
}

/** The resource kinds in use, for the service form */
export async function resourceKinds(): Promise<string[]> {
  const rows = await listResources();
  return [...new Set(rows.map((r) => r.kind))];
}

/** Every treatment with its bookable services */
export async function listServicesByTreatment() {
  const db = getDb();
  const [treatments, services] = await Promise.all([
    db
      .select({ id: schema.treatments.id, name: schema.treatments.name, duration: schema.treatments.duration, prices: schema.treatments.prices, categorySlug: schema.treatments.categorySlug })
      .from(schema.treatments)
      .orderBy(asc(schema.treatments.position), asc(schema.treatments.name)),
    db.select().from(schema.bookingServices).orderBy(asc(schema.bookingServices.position), asc(schema.bookingServices.id)),
  ]);
  return treatments.map((t) => ({ ...t, services: services.filter((s) => s.treatmentId === t.id) }));
}

export async function getService(id: number) {
  const db = getDb();
  const [service] = await db.select().from(schema.bookingServices).where(eq(schema.bookingServices.id, id));
  if (!service) return null;
  const [[treatment], requirements, staff] = await Promise.all([
    db.select({ id: schema.treatments.id, name: schema.treatments.name }).from(schema.treatments).where(eq(schema.treatments.id, service.treatmentId)),
    db.select({ kind: schema.serviceRequirements.resourceKind }).from(schema.serviceRequirements).where(eq(schema.serviceRequirements.serviceId, id)),
    db.select({ staffId: schema.staffServices.staffId, durationMin: schema.staffServices.durationMin }).from(schema.staffServices).where(eq(schema.staffServices.serviceId, id)),
  ]);
  return {
    service,
    treatment,
    kinds: requirements.map((r) => r.kind),
    staffIds: staff.map((s) => s.staffId),
    /** Each person's own length, where they have one */
    durations: new Map(staff.filter((s) => s.durationMin).map((s) => [s.staffId, s.durationMin!])),
  };
}

export async function listServiceNames(ids?: number[]) {
  const db = getDb();
  const rows = await db
    .select({ id: schema.bookingServices.id, name: schema.bookingServices.name, treatment: schema.treatments.name })
    .from(schema.bookingServices)
    .innerJoin(schema.treatments, eq(schema.treatments.id, schema.bookingServices.treatmentId))
    .where(ids ? inArray(schema.bookingServices.id, ids.length ? ids : [-1]) : undefined)
    .orderBy(asc(schema.treatments.position), asc(schema.bookingServices.position));
  return rows;
}

export async function listClosedDays() {
  const today = new Date().toISOString().slice(0, 10);
  return getDb().select().from(schema.closedDays).where(gte(schema.closedDays.day, today)).orderBy(asc(schema.closedDays.day));
}

/** Everyone's weekly hours, for the calendar */
export async function listAllHours(): Promise<StaffHour[]> {
  return getDb().select().from(schema.staffHours);
}

export type StaffShift = typeof schema.staffShifts.$inferSelect;

/** Shifts on Oslo dates from–to, inclusive, for everyone or one member of staff */
export async function listShifts(fromDate: string, toDate: string, staffId?: number): Promise<StaffShift[]> {
  return getDb()
    .select()
    .from(schema.staffShifts)
    .where(and(gte(schema.staffShifts.day, fromDate), lte(schema.staffShifts.day, toDate), staffId ? eq(schema.staffShifts.staffId, staffId) : undefined))
    .orderBy(asc(schema.staffShifts.day), asc(schema.staffShifts.startMin));
}

/** One member of staff's bookings that keep the time, per Oslo date, from–to inclusive */
export async function bookingsByDay(staffId: number, fromDate: string, toDate: string) {
  const rows = await getDb()
    .select({ startsAt: schema.bookings.startsAt, endsAt: schema.bookings.endsAt })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.staffId, staffId),
        inArray(schema.bookings.status, ["held", "confirmed"]),
        gte(schema.bookings.startsAt, osloToUtc(fromDate, 0)),
        lt(schema.bookings.startsAt, osloToUtc(addDays(toDate, 1), 0))
      )
    )
    .orderBy(asc(schema.bookings.startsAt));
  const byDay = new Map<string, { startMin: number; endMin: number }[]>();
  for (const b of rows) {
    const { date, minutes } = osloParts(b.startsAt);
    const list = byDay.get(date) ?? [];
    list.push({ startMin: minutes, endMin: minutes + Math.round((b.endsAt.getTime() - b.startsAt.getTime()) / 60_000) });
    byDay.set(date, list);
  }
  return byDay;
}
