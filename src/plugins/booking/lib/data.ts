import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import { urgencyForTime } from "@/lib/push/kinds";
import { bookingText } from "@/lib/push/text";
import { and, asc, eq, gt, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BookingStatus } from "@/db/schema";
import { durationFor, freeSlots, pickResources, type AvailabilityInput, type Interval, type Slot } from "./availability";
import { getBookingRules } from "./settings";
import { addDays, osloParts, osloToUtc } from "@/lib/booking/time";

// Bookings in the database: free times for a service, and creating, moving and changing bookings.
// getDb() has no transactions, so a booking and its rooms and machines are written in ONE SQL
// statement; the exclusion constraints (migration 0030) turn a double booking into error 23P01.

export type Booking = typeof schema.bookings.$inferSelect;
export type BookingService = typeof schema.bookingServices.$inferSelect;

/** Statuses that keep the time taken */
const TAKES_TIME = ["held", "confirmed", "no_show", "completed"] as const;

/** Holds whose payment time ran out give their time back (before every look at free times) */
export async function expireHolds(): Promise<number> {
  const rows = await getDb()
    .update(schema.bookings)
    .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: "system", updatedAt: new Date() })
    .where(and(eq(schema.bookings.status, "held"), lt(schema.bookings.holdExpiresAt, new Date())))
    .returning({ id: schema.bookings.id });
  return rows.length;
}

export interface AvailabilityOptions {
  /** Only this member of staff */
  staffId?: number | null;
  /** Leave this booking out (when moving it) */
  ignoreBookingId?: number;
  /** The admin may book unpublished services and from the start of today, ignoring notice and limits */
  admin?: boolean;
  /** The same length for everyone, instead of the service's and each person's own (moving a booking keeps its length) */
  durationMin?: number;
  /** Minutes on top of each person's length, or off it (the admin's «+15 min», a clinic, 2026-11-30) */
  extraMin?: number;
}

/** A length of at least 5 minutes */
const lengthOf = (minutes: number) => Math.max(5, Math.round(minutes));

/** Everything freeSlots needs for a service and Oslo dates, from the database */
export async function availabilityInput(
  service: BookingService,
  fromDate: string,
  toDate: string,
  options: AvailabilityOptions = {}
): Promise<AvailabilityInput> {
  const db = getDb();
  const rules = await getBookingRules();
  const windowStart = osloToUtc(fromDate, 0);
  const windowEnd = osloToUtc(addDays(toDate, 1), 0);

  const staffRows = await db
    .select({ id: schema.staff.id, schedule: schema.staff.schedule, durationMin: schema.staffServices.durationMin })
    .from(schema.staffServices)
    .innerJoin(schema.staff, eq(schema.staff.id, schema.staffServices.staffId))
    .where(
      and(
        eq(schema.staffServices.serviceId, service.id),
        eq(schema.staff.active, true),
        options.staffId ? eq(schema.staff.id, options.staffId) : undefined
      )
    )
    .orderBy(asc(schema.staff.position), asc(schema.staff.name));
  const staffIds = staffRows.map((s) => s.id);
  const none = [-1];

  const onShifts = staffRows.filter((s) => s.schedule === "vakter").map((s) => s.id);
  const [hours, shifts, bookings, absences, kinds, closed] = await Promise.all([
    db.select().from(schema.staffHours).where(inArray(schema.staffHours.staffId, staffIds.length ? staffIds : none)),
    db
      .select({ staffId: schema.staffShifts.staffId, day: schema.staffShifts.day, startMin: schema.staffShifts.startMin, endMin: schema.staffShifts.endMin })
      .from(schema.staffShifts)
      .where(and(inArray(schema.staffShifts.staffId, onShifts.length ? onShifts : none), gte(schema.staffShifts.day, fromDate), lte(schema.staffShifts.day, toDate))),
    db
      .select({ staffId: schema.bookings.staffId, start: schema.bookings.startsAt, end: schema.bookings.blockedUntil })
      .from(schema.bookings)
      .where(
        and(
          inArray(schema.bookings.staffId, staffIds.length ? staffIds : none),
          inArray(schema.bookings.status, [...TAKES_TIME]),
          lt(schema.bookings.startsAt, windowEnd),
          gt(schema.bookings.blockedUntil, windowStart),
          options.ignoreBookingId ? ne(schema.bookings.id, options.ignoreBookingId) : undefined
        )
      ),
    db
      .select({ staffId: schema.staffAbsences.staffId, start: schema.staffAbsences.startsAt, end: schema.staffAbsences.endsAt })
      .from(schema.staffAbsences)
      .where(
        and(
          inArray(schema.staffAbsences.staffId, staffIds.length ? staffIds : none),
          lt(schema.staffAbsences.startsAt, windowEnd),
          gt(schema.staffAbsences.endsAt, windowStart)
        )
      ),
    db.select({ kind: schema.serviceRequirements.resourceKind }).from(schema.serviceRequirements).where(eq(schema.serviceRequirements.serviceId, service.id)),
    db.select({ day: schema.closedDays.day }).from(schema.closedDays),
  ]);

  const busy = new Map<number, Interval[]>();
  for (const b of [...bookings, ...absences]) {
    const list = busy.get(b.staffId) ?? [];
    list.push({ start: b.start, end: b.end });
    busy.set(b.staffId, list);
  }

  const requirements: AvailabilityInput["requirements"] = [];
  for (const { kind } of kinds) {
    const resources = await db
      .select({ id: schema.resources.id })
      .from(schema.resources)
      .where(and(eq(schema.resources.kind, kind), eq(schema.resources.active, true)))
      .orderBy(asc(schema.resources.position), asc(schema.resources.id));
    const ids = resources.map((r) => r.id);
    const taken = await db
      .select({ resourceId: schema.bookingResources.resourceId, start: schema.bookingResources.startsAt, end: schema.bookingResources.blockedUntil })
      .from(schema.bookingResources)
      .where(
        and(
          inArray(schema.bookingResources.resourceId, ids.length ? ids : none),
          lt(schema.bookingResources.startsAt, windowEnd),
          gt(schema.bookingResources.blockedUntil, windowStart),
          options.ignoreBookingId ? ne(schema.bookingResources.bookingId, options.ignoreBookingId) : undefined
        )
      );
    requirements.push({
      kind,
      resources: ids.map((id) => ({ id, busy: taken.filter((t) => t.resourceId === id).map((t) => ({ start: t.start, end: t.end })) })),
    });
  }

  const now = new Date();
  const earliest = options.admin ? osloToUtc(osloParts(now).date, 0) : new Date(now.getTime() + rules.minNoticeHours * 3600_000);
  const lastDate = options.admin ? toDate : [toDate, addDays(osloParts(now).date, rules.maxDaysAhead)].sort()[0];

  return {
    fromDate,
    toDate: lastDate,
    durationMin: lengthOf(options.durationMin ?? service.durationMin + (options.extraMin ?? 0)),
    bufferMin: service.bufferMin,
    staff: staffRows.map(({ id, durationMin }) => ({
      id,
      hours: hours.filter((h) => h.staffId === id),
      ...(durationMin && !options.durationMin ? { durationMin: lengthOf(durationMin + (options.extraMin ?? 0)) } : {}),
      ...(onShifts.includes(id) ? { shifts: shifts.filter((h) => h.staffId === id) } : {}),
    })),
    busy,
    requirements,
    closedDays: new Set(closed.map((c) => c.day)),
    earliest,
    stepMin: rules.stepMin,
  };
}

export async function getBookingService(id: number, { published = false } = {}): Promise<BookingService | null> {
  const [service] = await getDb()
    .select()
    .from(schema.bookingServices)
    .where(and(eq(schema.bookingServices.id, id), published ? eq(schema.bookingServices.published, true) : undefined));
  return service ?? null;
}

/** Free start times for a service on Oslo dates */
export async function findSlots(service: BookingService, fromDate: string, toDate: string, options: AvailabilityOptions = {}): Promise<Slot[]> {
  await expireHolds();
  return freeSlots(await availabilityInput(service, fromDate, toDate, options));
}

/** Postgres «conflicting key value violates exclusion constraint», however the driver wraps it */
function isOverlap(error: unknown): boolean {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: string }).code === "23P01") return true;
  }
  return false;
}

const TAKEN = "Tiden ble nettopp tatt. Velg en annen tid.";

const intArray = (values: number[]) => (values.length ? sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::int[]` : sql`ARRAY[]::int[]`);

export interface NewBooking {
  service: BookingService;
  /** null = the first free member of staff */
  staffId: number | null;
  start: Date;
  customer: { userId?: string; name: string; email: string; phone: string; message: string };
  payment: "clinic" | "online";
  /** held = waiting for online payment until holdMinutes have passed */
  status: "confirmed" | "held";
  holdMinutes?: number;
  /** agent = an AI assistant with a key, for the business (src/plugins/booking/lib/manage.ts) */
  source: "nett" | "admin" | "agent";
  createdBy?: string;
  admin?: boolean;
  /** Minutes on top of the length, or off it (the admin only) */
  extraMin?: number;
}

export async function createBooking(input: NewBooking): Promise<{ booking: { id: number; publicId: string } } | { error: string }> {
  const { service, start } = input;
  await expireHolds();
  const { date, minutes } = osloParts(start);
  const availability = await availabilityInput(service, date, date, { staffId: input.staffId, admin: input.admin, extraMin: input.admin ? input.extraMin : undefined });
  const slot = freeSlots(availability).find((s) => s.minutes === minutes);
  if (!slot) return { error: "Tiden er ikke ledig lenger. Velg en annen tid." };
  const staffId = input.staffId ?? slot.staffIds[0];
  if (!slot.staffIds.includes(staffId)) return { error: "Den du har valgt, er ikke ledig på denne tiden." };

  // The length with this person (their own, or the service's)
  const endsAt = new Date(start.getTime() + durationFor(availability, staffId) * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferMin * 60_000);
  const resources = pickResources(availability.requirements, start, blockedUntil);
  if (!resources) return { error: TAKEN };
  const holdExpiresAt = input.status === "held" ? new Date(Date.now() + (input.holdMinutes ?? 30) * 60_000) : null;
  const c = input.customer;

  try {
    const { rows } = await getDb().execute<{ id: number; public_id: string }>(sql`
      with b as (
        insert into bookings (service_id, service_name, staff_id, starts_at, ends_at, blocked_until, status,
          customer_user_id, customer_name, customer_email, customer_phone, message, price_ore, payment,
          hold_expires_at, source, created_by)
        values (${service.id}, ${service.name}, ${staffId}, ${start.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz,
          ${blockedUntil.toISOString()}::timestamptz, ${input.status}, ${c.userId ?? ""}, ${c.name}, ${c.email}, ${c.phone},
          ${c.message}, ${service.priceOre}, ${input.payment}, ${holdExpiresAt ? holdExpiresAt.toISOString() : null}::timestamptz,
          ${input.source}, ${input.createdBy ?? ""})
        returning id, public_id
      ), r as (
        insert into booking_resources (booking_id, resource_id, starts_at, blocked_until)
        select b.id, x, ${start.toISOString()}::timestamptz, ${blockedUntil.toISOString()}::timestamptz from b cross join unnest(${intArray(resources)}) as x
      )
      select id, public_id from b`);
    // Booked and confirmed on the web (paid later or in the clinic): to the phones with the Tuli app.
    // Held times are told when they are paid (payment.ts); times made in the admin are not told.
    if (input.status === "confirmed" && input.source === "nett") await pushToAdminsLater("time", bookingText(rows[0].id, start), urgencyForTime(start, 3));
    return { booking: { id: rows[0].id, publicId: rows[0].public_id } };
  } catch (error) {
    if (isOverlap(error)) return { error: TAKEN };
    throw error;
  }
}

/** Move a booking to another time or member of staff, keeping its rooms and machines where they are free */
export async function moveBooking(id: number, start: Date, staffId: number): Promise<{ ok: true } | { error: string }> {
  const db = getDb();
  await expireHolds();
  const [booking] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
  if (!booking || !["held", "confirmed"].includes(booking.status)) return { error: "Timen kan ikke flyttes." };
  const service = booking.serviceId ? await getBookingService(booking.serviceId) : null;
  if (!service) return { error: "Tjenesten finnes ikke lenger, så timen kan ikke flyttes. Avbestill og lag en ny." };

  const { date, minutes } = osloParts(start);
  // A moved booking keeps its length, also when it was made longer or shorter
  const length = Math.round((booking.endsAt.getTime() - booking.startsAt.getTime()) / 60_000);
  const availability = await availabilityInput(service, date, date, { staffId, ignoreBookingId: id, admin: true, durationMin: length });
  const slot = freeSlots(availability).find((s) => s.minutes === minutes);
  if (!slot || !slot.staffIds.includes(staffId)) return { error: "Den du har valgt, er ikke ledig på denne tiden." };
  const endsAt = new Date(start.getTime() + length * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferMin * 60_000);

  // Keep each room or machine that is free at the new time; pick another only where it is not
  const current = await db
    .select({ resourceId: schema.bookingResources.resourceId, kind: schema.resources.kind })
    .from(schema.bookingResources)
    .innerJoin(schema.resources, eq(schema.resources.id, schema.bookingResources.resourceId))
    .where(eq(schema.bookingResources.bookingId, id));
  const free = (r: { busy: Interval[] }) => !r.busy.some((b) => b.start < blockedUntil && start < b.end);
  const keep: number[] = [];
  const add: number[] = [];
  for (const req of availability.requirements) {
    const mine = current.find((c) => c.kind === req.kind);
    const same = mine && req.resources.find((r) => r.id === mine.resourceId);
    if (same && free(same)) keep.push(same.id);
    else {
      const other = req.resources.find(free);
      if (!other) return { error: TAKEN };
      add.push(other.id);
    }
  }
  const drop = current.map((c) => c.resourceId).filter((r) => !keep.includes(r));

  try {
    // The trigger moves the kept rows along with the booking
    await db.execute(sql`
      with u as (
        update bookings set staff_id = ${staffId}, starts_at = ${start.toISOString()}::timestamptz, ends_at = ${endsAt.toISOString()}::timestamptz,
          blocked_until = ${blockedUntil.toISOString()}::timestamptz, reminder_sent_at = null, updated_at = now()
        where id = ${id} and status in ('held', 'confirmed') returning id
      ), d as (
        delete from booking_resources where booking_id in (select id from u) and resource_id = any(${intArray(drop)})
      )
      insert into booking_resources (booking_id, resource_id, starts_at, blocked_until)
      select u.id, x, ${start.toISOString()}::timestamptz, ${blockedUntil.toISOString()}::timestamptz from u cross join unnest(${intArray(add)}) as x`);
    return { ok: true };
  } catch (error) {
    if (isOverlap(error)) return { error: TAKEN };
    throw error;
  }
}

/**
 * Makes a booking longer or shorter by `deltaMin` (a clinic, 2026-11-30: «kunne utvide behandlingene selv med feks 15
 * min ekstra eller fjerne 15 min»). The start stays; the pause after moves along. The database refuses it when
 * the person, a room or a machine has something else in the new time (the trigger moves the rooms and machines).
 * Working hours and shifts are not checked: the business decides.
 */
export async function resizeBooking(id: number, deltaMin: number): Promise<{ ok: true; endsAt: Date } | { error: string }> {
  const db = getDb();
  const [booking] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
  if (!booking || !["held", "confirmed"].includes(booking.status)) return { error: "Timen kan ikke endres." };
  const endsAt = new Date(booking.endsAt.getTime() + deltaMin * 60_000);
  if (endsAt.getTime() - booking.startsAt.getTime() < 5 * 60_000) return { error: "Timen kan ikke bli kortere enn 5 minutter." };
  const blockedUntil = new Date(booking.blockedUntil.getTime() + deltaMin * 60_000);
  try {
    await db
      .update(schema.bookings)
      .set({ endsAt, blockedUntil, updatedAt: new Date() })
      .where(and(eq(schema.bookings.id, id), inArray(schema.bookings.status, ["held", "confirmed"])));
    return { ok: true, endsAt };
  } catch (error) {
    if (isOverlap(error)) return { error: "Det er en annen time, eller rommet eller maskinen er tatt, rett etter. Flytt den først." };
    throw error;
  }
}

export async function setBookingStatus(id: number, status: Exclude<BookingStatus, "held">, by: string) {
  await getDb()
    .update(schema.bookings)
    .set({
      status,
      updatedAt: new Date(),
      ...(status === "cancelled" ? { cancelledAt: new Date(), cancelledBy: by } : {}),
    })
    .where(eq(schema.bookings.id, id));
}

export interface CalendarBooking {
  id: number;
  staffId: number;
  serviceName: string;
  customerName: string;
  startsAt: Date;
  endsAt: Date;
  blockedUntil: Date;
  status: BookingStatus;
  payment: "clinic" | "online";
  paidOre: number;
}

/** Bookings that are not cancelled, starting between two instants */
export async function listCalendar(from: Date, to: Date): Promise<CalendarBooking[]> {
  await expireHolds();
  return getDb()
    .select({
      id: schema.bookings.id,
      staffId: schema.bookings.staffId,
      serviceName: schema.bookings.serviceName,
      customerName: schema.bookings.customerName,
      startsAt: schema.bookings.startsAt,
      endsAt: schema.bookings.endsAt,
      blockedUntil: schema.bookings.blockedUntil,
      status: schema.bookings.status,
      payment: schema.bookings.payment,
      paidOre: schema.bookings.paidOre,
    })
    .from(schema.bookings)
    .where(and(ne(schema.bookings.status, "cancelled"), lt(schema.bookings.startsAt, to), gt(schema.bookings.blockedUntil, from)))
    .orderBy(asc(schema.bookings.startsAt));
}

export async function getBooking(id: number) {
  const db = getDb();
  const [booking] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
  if (!booking) return null;
  const resources = await db
    .select({ name: schema.resources.name })
    .from(schema.bookingResources)
    .innerJoin(schema.resources, eq(schema.resources.id, schema.bookingResources.resourceId))
    .where(eq(schema.bookingResources.bookingId, id));
  return { booking, resources: resources.map((r) => r.name) };
}

/** Absences overlapping two instants, for shading the calendar */
export async function listAbsences(from: Date, to: Date) {
  return getDb()
    .select()
    .from(schema.staffAbsences)
    .where(and(lt(schema.staffAbsences.startsAt, to), gt(schema.staffAbsences.endsAt, from)));
}

/** Services customers can book: published, on a published treatment, with at least one active member of staff */
export async function listBookableServices() {
  const db = getDb();
  const rows = await db
    .select({
      service: schema.bookingServices,
      treatmentName: schema.treatments.name,
      treatmentSlug: schema.treatments.slug,
      categorySlug: schema.treatments.categorySlug,
    })
    .from(schema.bookingServices)
    .innerJoin(schema.treatments, eq(schema.treatments.id, schema.bookingServices.treatmentId))
    .where(
      and(
        eq(schema.bookingServices.published, true),
        eq(schema.treatments.published, true),
        sql`exists (select 1 from staff_services ss join staff s on s.id = ss.staff_id where ss.service_id = ${schema.bookingServices.id} and s.active)`
      )
    )
    .orderBy(asc(schema.treatments.position), asc(schema.treatments.name), asc(schema.bookingServices.position), asc(schema.bookingServices.id));
  return rows;
}

/** Active staff who perform a service, for the customer's choice */
export async function staffForService(serviceId: number) {
  return getDb()
    .select({
      id: schema.staff.id,
      name: schema.staff.name,
      title: schema.staff.title,
      image: schema.staff.image,
      bio: schema.staff.bio,
      durationMin: schema.staffServices.durationMin,
    })
    .from(schema.staffServices)
    .innerJoin(schema.staff, eq(schema.staff.id, schema.staffServices.staffId))
    .where(and(eq(schema.staffServices.serviceId, serviceId), eq(schema.staff.active, true)))
    .orderBy(asc(schema.staff.position), asc(schema.staff.name));
}

/** A customer's bookings, newest first */
export async function listCustomerBookings(userId: string) {
  await expireHolds();
  return getDb()
    .select({ booking: schema.bookings, staffName: schema.staff.name })
    .from(schema.bookings)
    .innerJoin(schema.staff, eq(schema.staff.id, schema.bookings.staffId))
    .where(eq(schema.bookings.customerUserId, userId))
    .orderBy(sql`${schema.bookings.startsAt} desc`)
    .limit(50);
}

export async function getBookingByPublicId(publicId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return null;
  const [booking] = await getDb().select().from(schema.bookings).where(eq(schema.bookings.publicId, publicId));
  return booking ?? null;
}

/** The customer's mobile number from an earlier booking or the club, to fill in the form */
export async function knownPhone(userId: string): Promise<string> {
  const db = getDb();
  const [last] = await db
    .select({ phone: schema.bookings.customerPhone })
    .from(schema.bookings)
    .where(and(eq(schema.bookings.customerUserId, userId), ne(schema.bookings.customerPhone, "")))
    .orderBy(sql`${schema.bookings.createdAt} desc`)
    .limit(1);
  if (last) return last.phone;
  const [member] = await db.select({ phone: schema.clubMembers.phone }).from(schema.clubMembers).where(eq(schema.clubMembers.userId, userId));
  return member?.phone ?? "";
}
