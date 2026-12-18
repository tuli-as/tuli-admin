"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gte, lte, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ONLINE_PAYMENT, type OnlinePayment } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/admin";
import { journalFixedDataChange, serviceSnapshot, type Snapshot } from "@/lib/kasse/fixed-data";
import { hasModule } from "@/lib/tenant/context";
import { saveBookingRules } from "../../../lib/settings";
import { DEFAULT_HOURS, STEP_CHOICES, WEEKDAYS, type BookingRules } from "../../../lib/rules";
import { bookingsByDay } from "../../../lib/setup";
import { addDays, formatMinutes, osloToUtc, parseTime, weekdayOf } from "@/lib/booking/time";
import type { PriceGroup } from "@/lib/treatment-types";
import { priceRows } from "../../../lib/price-rows";
import { getWords } from "@/lib/tenant/get-words";
import type { FormState } from "@/lib/form-state";

// Admin → Booking → Oppsett: staff, working hours, absences, rooms and machines, bookable
// services, closed days and rules. Every action checks admin access and that booking is on.


const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
const ids = (formData: FormData, key: string) => [...new Set(formData.getAll(key).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

async function guard() {
  const admin = await requireAdmin("/admin/booking/oppsett");
  if (!(await hasModule("booking"))) throw new Error("Booking er ikke slått på");
  return admin;
}

const refresh = () => revalidatePath("/admin/booking", "layout");

/** "09:00-11:30, 12:00-16:00" → periods; a string is the error */
function parsePeriods(value: string, day: string): { startMin: number; endMin: number }[] | string {
  if (!value.trim()) return [];
  const periods: { startMin: number; endMin: number }[] = [];
  // «10-16» and «10.30-16» as well as «10:00-16:00»
  const clock = (t: string) => (/^\d{1,2}$/.test(t) ? `${t}:00` : t.replace(".", ":"));
  for (const part of value.split(",")) {
    // Exactly a start and an end (simulering 2026-12-01: «tull og tøys» had no end, and the page crashed)
    const pieces = part.split(/[–-]/);
    if (pieces.length !== 2) return `${day}: skriv tidene som 09:00-16:00, og skill flere med komma.`;
    const [from, to] = pieces.map((s) => clock(s.trim()));
    const startMin = parseTime(from);
    const endMin = parseTime(to);
    if (startMin === null || endMin === null) return `${day}: skriv tidene som 09:00-16:00, og skill flere med komma.`;
    // Over midnight: the night belongs to two days (simulering 2026-12-01: «22:00-02:00»)
    if (endMin <= startMin) return endMin < 6 * 60 && startMin >= 12 * 60 ? `${day}: tider over midnatt deles i to, for eksempel ${formatMinutes(startMin)}-24:00 her og 00:00-${formatMinutes(endMin)} dagen etter.` : `${day}: sluttiden må være etter starttiden.`;
    periods.push({ startMin, endMin });
  }
  periods.sort((a, b) => a.startMin - b.startMin);
  for (let i = 1; i < periods.length; i++) {
    if (periods[i].startMin < periods[i - 1].endMin) return `${day}: tidene overlapper.`;
  }
  return periods;
}

export async function saveStaff(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const name = text(formData, "name", 80);
  if (!name) return { error: "Skriv inn navnet." };
  const email = text(formData, "email", 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-postadressen ser ikke riktig ut." };
  const color = text(formData, "color", 7);
  const values = {
    name,
    title: text(formData, "title", 80),
    email,
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : "",
    // A link that is a picture on the web, or nothing (Ryan 2026-11-30)
    image: /^https:\/\/[^\s"'<>]+$/.test(text(formData, "image", 600)) ? text(formData, "image", 600) : "",
    bio: text(formData, "bio", 400),
    active: formData.get("active") === "on",
    // «vakter»: own dates and times, set week by week further down the page
    schedule: formData.get("schedule") === "vakter" ? "vakter" : "uke",
  };

  // Validate everything before writing (no transactions)
  const hours: { weekday: number; startMin: number; endMin: number }[] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    const periods = parsePeriods(text(formData, `hours_${weekday}`, 200), WEEKDAYS[weekday - 1]);
    if (typeof periods === "string") return { error: periods };
    hours.push(...periods.map((p) => ({ weekday, ...p })));
  }
  const serviceIds = ids(formData, "services");

  let staffId = id;
  if (staffId) {
    await db.update(schema.staff).set(values).where(eq(schema.staff.id, staffId));
  } else {
    const [row] = await db.insert(schema.staff).values(values).returning({ id: schema.staff.id });
    staffId = row.id;
  }
  await db.delete(schema.staffHours).where(eq(schema.staffHours.staffId, staffId));
  if (hours.length) await db.insert(schema.staffHours).values(hours.map((h) => ({ staffId: staffId!, ...h })));
  // Keep the links that stay, with their own lengths; remove the others and add the new
  await db
    .delete(schema.staffServices)
    .where(and(eq(schema.staffServices.staffId, staffId), serviceIds.length ? notInArray(schema.staffServices.serviceId, serviceIds) : undefined));
  if (serviceIds.length) await db.insert(schema.staffServices).values(serviceIds.map((serviceId) => ({ staffId: staffId!, serviceId }))).onConflictDoNothing();
  refresh();
  if (!id) redirect(`/admin/booking/oppsett/behandler/${staffId}?lagret=1`);
  return { ok: "Lagret." };
}

export async function deleteStaff(formData: FormData) {
  await guard();
  const id = Number(formData.get("id"));
  try {
    await getDb().delete(schema.staff).where(eq(schema.staff.id, id));
  } catch {
    // Has bookings: keep the history and hide the person instead
    await getDb().update(schema.staff).set({ active: false }).where(eq(schema.staff.id, id));
  }
  refresh();
  redirect("/admin/booking/oppsett");
}

export async function addAbsence(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await guard();
  const staffId = Number(formData.get("staffId"));
  const fromDate = text(formData, "fromDate", 10);
  const toDate = text(formData, "toDate", 10) || fromDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) return { error: "Velg fra- og til-dato." };
  const fromTime = text(formData, "fromTime", 5);
  const toTime = text(formData, "toTime", 5);
  const fromMin = fromTime ? parseTime(fromTime) : 0;
  const toMin = toTime ? parseTime(toTime) : 1440;
  if (fromMin === null || toMin === null) return { error: "Skriv klokkeslett som 09:00, eller la feltet stå tomt for hele dagen." };
  const startsAt = osloToUtc(fromDate, fromMin);
  const endsAt = osloToUtc(toDate, toMin);
  if (endsAt <= startsAt) return { error: "Slutten må være etter starten." };
  await getDb()
    .insert(schema.staffAbsences)
    .values({ staffId, startsAt, endsAt, reason: text(formData, "reason", 80), createdBy: admin.email });
  refresh();
  return { ok: "Fraværet er lagt inn." };
}

export async function deleteAbsence(formData: FormData) {
  await guard();
  await getDb()
    .delete(schema.staffAbsences)
    .where(and(eq(schema.staffAbsences.id, Number(formData.get("id"))), eq(schema.staffAbsences.staffId, Number(formData.get("staffId")))));
  refresh();
}

const shortDay = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayName = (date: string) => {
  const name = shortDay.format(new Date(`${date}T12:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/**
 * One week of shifts for a member of staff on «vakter» (a clinic, 2026-11-30): a field per day, «09:00-15:00» or
 * empty for off. The week's shifts are replaced. Bookings already made are kept; those that now fall outside the
 * shifts are named, so the business can move them or put the shift back.
 */
export async function saveShiftWeek(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await guard();
  const staffId = Number(formData.get("staffId"));
  const monday = text(formData, "week", 10);
  if (!Number.isInteger(staffId) || staffId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(monday) || weekdayOf(monday) !== 1) return { error: "Uken mangler. Last siden på nytt." };
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const rows: { staffId: number; day: string; startMin: number; endMin: number; createdBy: string }[] = [];
  const periodsByDay = new Map<string, { startMin: number; endMin: number }[]>();
  for (const day of days) {
    const periods = parsePeriods(text(formData, `shift_${day}`, 200), dayName(day));
    if (typeof periods === "string") return { error: periods };
    periodsByDay.set(day, periods);
    rows.push(...periods.map((p) => ({ staffId, day, ...p, createdBy: admin.email })));
  }
  const db = getDb();
  const [member] = await db.select({ id: schema.staff.id }).from(schema.staff).where(eq(schema.staff.id, staffId));
  if (!member) return { error: "Finner ikke personen." };
  await db.delete(schema.staffShifts).where(and(eq(schema.staffShifts.staffId, staffId), gte(schema.staffShifts.day, days[0]), lte(schema.staffShifts.day, days[6])));
  if (rows.length) await db.insert(schema.staffShifts).values(rows);
  refresh();

  const booked = await bookingsByDay(staffId, days[0], days[6]);
  const outside: string[] = [];
  for (const [day, list] of booked) {
    const periods = periodsByDay.get(day) ?? [];
    for (const b of list) {
      if (!periods.some((p) => p.startMin <= b.startMin && b.endMin <= p.endMin)) outside.push(`${dayName(day)} ${formatMinutes(b.startMin)}`);
    }
  }
  if (outside.length) return { ok: `Lagret. Obs: ${outside.length === 1 ? "denne timen ligger" : "disse timene ligger"} utenfor vaktene og står fortsatt: ${outside.join(", ")}.` };
  return { ok: "Vaktene er lagret." };
}

export async function saveResource(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const name = text(formData, "name", 80);
  const kind = text(formData, "kind", 60);
  if (!name || !kind) {
    const w = await getWords();
    return { error: `Skriv inn navn og type, for eksempel «${w.resourceExample}» og «${w.resourceTypeExample}».` };
  }
  // The same type whatever the case: «Behandlingsrom» and «behandlingsrom» became two types, each with one room
  // (simulering 2026-12-01), so the spelling already there is used
  const known = await getDb().selectDistinct({ kind: schema.resources.kind }).from(schema.resources);
  const same = known.find((k) => k.kind.trim().toLocaleLowerCase("nb") === kind.toLocaleLowerCase("nb"));
  await getDb().insert(schema.resources).values({ name, kind: same?.kind ?? kind });
  refresh();
  return { ok: `«${name}» er lagt til.` };
}

export async function toggleResource(formData: FormData) {
  await guard();
  await getDb()
    .update(schema.resources)
    .set({ active: formData.get("active") === "true" })
    .where(eq(schema.resources.id, Number(formData.get("id"))));
  refresh();
}

export async function deleteResource(formData: FormData) {
  await guard();
  const id = Number(formData.get("id"));
  try {
    await getDb().delete(schema.resources).where(eq(schema.resources.id, id));
  } catch {
    // Used by bookings: take it out of use instead
    await getDb().update(schema.resources).set({ active: false }).where(eq(schema.resources.id, id));
  }
  refresh();
}

/** One service per price on the treatment, not published until the duration is checked */
export async function createServicesFromPrices(formData: FormData) {
  const admin = await guard();
  await servicesFromPrices(Number(formData.get("treatmentId")), admin);
  refresh();
}

/**
 * The services made from one treatment's prices (those not there already). Each gets the length written on
 * its price or on the treatment; one with no length written gets 30 minutes and is listed in `guessed`
 * (simulering 2026-12-01: «Heldag» and «PT-time 60 min» were published as 30 minutes).
 */
async function servicesFromPrices(treatmentId: number, admin: Awaited<ReturnType<typeof guard>>): Promise<{ ids: number[]; guessed: number[] }> {
  const db = getDb();
  const [treatment] = await db.select().from(schema.treatments).where(eq(schema.treatments.id, treatmentId));
  if (!treatment) return { ids: [], guessed: [] };
  const existing = await db.select({ name: schema.bookingServices.name }).from(schema.bookingServices).where(eq(schema.bookingServices.treatmentId, treatmentId));
  const taken = new Set(existing.map((s) => s.name));
  const rows = priceRows({ name: treatment.name, prices: treatment.prices as PriceGroup[], duration: treatment.duration });
  const fresh = rows.filter((r) => r.name && !taken.has(r.name) && !taken.has(r.legacyName));
  if (!fresh.length) return { ids: [], guessed: [] };
  const made = await db
    .insert(schema.bookingServices)
    .values(fresh.map((r, i) => ({ treatmentId, name: r.name, durationMin: r.durationMin ?? 30, priceOre: Math.round(r.price * 100), position: existing.length + i })))
    .returning();
  const after: Snapshot = Object.fromEntries(made.map((m) => [`T${m.id}`, { name: m.name, priceOre: m.priceOre, vatRate: m.vatRate }]));
  await journalFixedDataChange({}, after, admin);
  return { ids: made.map((m) => m.id), guessed: made.filter((_, i) => fresh[i].durationMin === null).map((m) => m.id) };
}

/**
 * «Sett opp booking» (simulering 2026-11-28, V5): what a small salon needs, in one go. The admin as the
 * first person customers book with (Monday to Friday 09–17, changed afterwards), one service per price on
 * every treatment, each one done by everyone active, and published. Nothing that is there is changed,
 * except that services without anyone get everyone, and are published.
 */
export async function quickSetupBooking(formData?: FormData): Promise<void> {
  const admin = await guard();
  const db = getDb();
  let staff = await db.select({ id: schema.staff.id }).from(schema.staff).where(eq(schema.staff.active, true));
  if (!staff.length) {
    const [row] = await db
      .insert(schema.staff)
      // No title: the example («Frisør») is only an example, and the customers see the title (simulering
      // 2026-11-29, F4: a barber, a tattoo artist and a dog groomer were all shown as «Frisør»)
      .values({ name: admin.name || admin.email.split("@")[0], title: "", email: admin.email.toLowerCase(), color: "", active: true })
      .returning({ id: schema.staff.id });
    await db.insert(schema.staffHours).values(DEFAULT_HOURS.map((h) => ({ staffId: row.id, ...h })));
    staff = [row];
  }
  const treatments = await db.select({ id: schema.treatments.id }).from(schema.treatments);
  // Those with no length written are made, but wait for the length to be checked before customers see them
  const guessed = new Set<number>();
  for (const t of treatments) for (const id of (await servicesFromPrices(t.id, admin)).guessed) guessed.add(id);
  const services = await db.select({ id: schema.bookingServices.id }).from(schema.bookingServices);
  const links = await db.select({ serviceId: schema.staffServices.serviceId }).from(schema.staffServices);
  const linked = new Set(links.map((l) => l.serviceId));
  const lonely = services.filter((sv) => !linked.has(sv.id));
  if (lonely.length) await db.insert(schema.staffServices).values(lonely.flatMap((sv) => staff.map((st) => ({ staffId: st.id, serviceId: sv.id })))).onConflictDoNothing();
  for (const sv of lonely) {
    if (!guessed.has(sv.id)) await db.update(schema.bookingServices).set({ published: true, updatedAt: new Date() }).where(eq(schema.bookingServices.id, sv.id));
  }
  refresh();
  // Back to the calendar when started there (on a phone, Oppsett asks for a larger screen)
  const back = formData?.get("fra") === "kalender" ? "/admin/booking" : "/admin/booking/oppsett";
  redirect(`${back}?klar=1${guessed.size ? `&sjekk=${guessed.size}` : ""}`);
}

/**
 * One person over to «Egne vakter», from the Vakter page (simulering 2026-12-01: a personal trainer with only a
 * phone was sent to Oppsett, which is for a larger screen, to choose it)
 */
export async function switchToShifts(formData: FormData) {
  await guard();
  const id = Number(formData.get("id"));
  await getDb().update(schema.staff).set({ schedule: "vakter" }).where(eq(schema.staff.id, id));
  refresh();
  redirect(`/admin/booking/vakter?behandler=${id}`);
}

export async function newService(formData: FormData) {
  const admin = await guard();
  const treatmentId = Number(formData.get("treatmentId"));
  const [row] = await getDb()
    .insert(schema.bookingServices)
    .values({ treatmentId, name: "Ny tjeneste", durationMin: 30, priceOre: 0 })
    .returning({ id: schema.bookingServices.id });
  await journalFixedDataChange({}, await serviceSnapshot(row.id), admin);
  refresh();
  redirect(`/admin/booking/oppsett/tjeneste/${row.id}`);
}

export async function saveService(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await guard();
  const db = getDb();
  const id = Number(formData.get("id"));
  const before = await serviceSnapshot(id);
  const name = text(formData, "name", 120);
  if (!name) return { error: "Skriv inn navnet." };
  const durationMin = Number(formData.get("durationMin"));
  const bufferMin = Number(formData.get("bufferMin") || 0);
  // «650,00 kr» and «1 200» as under Tjenester (simulering 2026-12-01: «650,00 kr» was refused here)
  const price = Number(String(formData.get("price") ?? "").replace(/\s|kr/gi, "").replace(",", "."));
  if (!Number.isInteger(durationMin) || durationMin < 5 || durationMin > 600) return { error: "Varigheten må være mellom 5 og 600 minutter." };
  if (!Number.isInteger(bufferMin) || bufferMin < 0 || bufferMin > 240) return { error: "Pausen må være mellom 0 og 240 minutter." };
  if (!Number.isFinite(price) || price < 0) return { error: "Skriv inn prisen i kroner." };
  const onlinePayment = String(formData.get("onlinePayment")) as OnlinePayment;
  if (!ONLINE_PAYMENT.includes(onlinePayment)) return { error: "Velg betaling." };
  const published = formData.get("published") === "on";
  const kinds = [...new Set(formData.getAll("kinds").map(String).filter(Boolean))];
  const staffIds = ids(formData, "staff");
  if (published && !staffIds.length) return { error: `Velg minst én ${(await getWords()).staff} før den publiseres.` };
  // Each person's own length; empty or the same as the service's = none
  const own = new Map<number, number>();
  for (const staffId of staffIds) {
    const raw = String(formData.get(`dur_${staffId}`) ?? "").trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 5 || n > 600) return { error: "Egen lengde må være mellom 5 og 600 minutter." };
    if (n !== durationMin) own.set(staffId, n);
  }

  await db
    .update(schema.bookingServices)
    .set({ name, durationMin, bufferMin, priceOre: Math.round(price * 100), onlinePayment, published, updatedAt: new Date() })
    .where(eq(schema.bookingServices.id, id));
  await journalFixedDataChange(before, await serviceSnapshot(id), admin);
  await db.delete(schema.serviceRequirements).where(eq(schema.serviceRequirements.serviceId, id));
  if (kinds.length) await db.insert(schema.serviceRequirements).values(kinds.map((resourceKind) => ({ serviceId: id, resourceKind })));
  await db.delete(schema.staffServices).where(eq(schema.staffServices.serviceId, id));
  if (staffIds.length) await db.insert(schema.staffServices).values(staffIds.map((staffId) => ({ staffId, serviceId: id, durationMin: own.get(staffId) ?? null })));
  refresh();
  return { ok: "Lagret." };
}

export async function deleteService(formData: FormData) {
  const admin = await guard();
  const id = Number(formData.get("id"));
  const before = await serviceSnapshot(id);
  await getDb().delete(schema.bookingServices).where(eq(schema.bookingServices.id, id));
  await journalFixedDataChange(before, {}, admin);
  refresh();
  redirect("/admin/booking/oppsett#tjenester");
}

export async function addClosedDay(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const day = text(formData, "day", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Velg en dato." };
  // Several days at once, «til» included (simulering 2026-12-01: Christmas was put in one day at a time)
  const until = text(formData, "until", 10) || day;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < day) return { error: "Til-datoen må være samme dag eller senere." };
  const days: string[] = [];
  for (let d = day; d <= until && days.length <= 62; d = addDays(d, 1)) days.push(d);
  if (days.length > 62) return { error: "Steng høyst to måneder om gangen." };
  const reason = text(formData, "reason", 80);
  for (const d of days) await getDb().insert(schema.closedDays).values({ day: d, reason }).onConflictDoUpdate({ target: schema.closedDays.day, set: { reason } });
  refresh();
  return { ok: days.length === 1 ? "Dagen er stengt for timebestilling." : `${days.length} dager er stengt for timebestilling.` };
}

export async function deleteClosedDay(formData: FormData) {
  await guard();
  await getDb().delete(schema.closedDays).where(eq(schema.closedDays.day, text(formData, "day", 10)));
  refresh();
}

export async function saveRules(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const num = (key: string) => Number(String(formData.get(key) ?? "").replace(",", "."));
  const rules: BookingRules = {
    stepMin: num("stepMin"),
    minNoticeHours: num("minNoticeHours"),
    maxDaysAhead: num("maxDaysAhead"),
    cancelHours: num("cancelHours"),
    noShowFeeOre: Math.round(num("noShowFee") * 100),
  };
  if (!STEP_CHOICES.includes(rules.stepMin)) return { error: "Velg avstand mellom tidene." };
  if (!(rules.minNoticeHours >= 0 && rules.minNoticeHours <= 168)) return { error: "Varselet må være mellom 0 og 168 timer." };
  if (!(Number.isInteger(rules.maxDaysAhead) && rules.maxDaysAhead >= 1 && rules.maxDaysAhead <= 365)) return { error: "Hvor langt fram må være mellom 1 og 365 dager." };
  if (!(rules.cancelHours >= 0 && rules.cancelHours <= 168)) return { error: "Fristen må være mellom 0 og 168 timer." };
  if (!(rules.noShowFeeOre >= 0 && rules.noShowFeeOre <= 1_000_000)) return { error: "Skriv inn gebyret i kroner." };
  await saveBookingRules(rules);
  refresh();
  return { ok: "Reglene er lagret." };
}
