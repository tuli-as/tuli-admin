"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { hasModule } from "@/lib/tenant/context";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { osloToUtc, parseTime } from "@/lib/booking/time";
import { freeSlug, getCourse } from "../../api/data";
import { weeklySessions } from "../../lib/rules";
import { cancelCourseSession, cancelSignup, offerNext } from "../../lib/signup";
import type { FormState } from "@/lib/form-state";

// Admin → Kurs (docs/kurs.md): the course, its sessions, and the participants.

async function guard() {
  const admin = await requireAdmin("/admin/kurs");
  if (!(await hasModule("courses"))) throw new Error("Kurs er ikke slått på");
  return admin;
}

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string) => {
  const raw = String(f.get(k) ?? "").replace(/\s|kr/gi, "").replace(",", ".");
  return raw === "" ? null : Number(raw);
};

async function refresh(slug?: string) {
  revalidatePath("/admin/kurs", "layout");
  await revalidateSitePath("/kurs");
  await revalidateSitePath("/");
  if (slug) await revalidateSitePath(`/kurs/${slug}`);
}

export async function saveCourse(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const title = text(formData, "title", 120);
  if (!title) return { error: "Skriv inn navnet på kurset." };
  const kind = String(formData.get("kind"));
  if (!["enkelt", "rekke", "fast"].includes(kind)) return { error: "Velg hva slags kurs det er." };
  const price = int(formData, "price");
  if (price === null || !Number.isFinite(price) || price < 0 || price > 100000) return { error: "Skriv prisen i kroner (0 for gratis)." };
  const vatRate = Number(formData.get("vatRate"));
  if (![25, 15, 12, 0].includes(vatRate)) return { error: "Velg mva-sats." };
  const capacity = int(formData, "capacity");
  if (capacity === null || !Number.isInteger(capacity) || capacity < 1 || capacity > 1000) return { error: "Antall plasser: et helt tall fra 1." };
  const cancelHours = int(formData, "cancelHours");
  if (cancelHours === null || !Number.isInteger(cancelHours) || cancelHours < 0 || cancelHours > 24 * 60) return { error: "Avmeldingsfristen: hele timer." };
  const values = {
    title,
    kind: kind as "enkelt" | "rekke" | "fast",
    description: text(formData, "description", 4000),
    location: text(formData, "location", 200),
    priceOre: Math.round(price * 100),
    vatRate,
    capacity,
    cancelHours,
    published: formData.get("published") === "on",
    updatedAt: new Date(),
  };
  if (id) {
    const before = await getCourse(id);
    if (!before) return { error: "Fant ikke kurset." };
    // The kind decides where seats are counted: not changed once someone has signed up
    if (before.course.kind !== values.kind) {
      const [any] = await db.select({ id: schema.courseSignups.id }).from(schema.courseSignups).where(eq(schema.courseSignups.courseId, id)).limit(1);
      if (any) return { error: "Typen kan ikke endres når noen har meldt seg på." };
    }
    if (values.published && !before.sessions.some((s) => !s.cancelledAt)) return { error: "Legg til minst én gang før kurset publiseres." };
    await db.update(schema.courses).set(values).where(eq(schema.courses.id, id));
    await refresh(before.course.slug);
    // More seats: the waitlist moves up
    if (capacity > before.course.capacity) {
      if (values.kind === "rekke") await offerNext(id, null);
      else for (const s of before.sessions.filter((s) => !s.cancelledAt)) await offerNext(id, s.id);
    }
    return { ok: "Lagret." };
  }
  const slug = await freeSlug(title);
  const [row] = await db.insert(schema.courses).values({ ...values, slug, published: false }).returning({ id: schema.courses.id });
  await refresh();
  redirect(`/admin/kurs/${row.id}?ny=1`);
}

/** One session (date, from, to), or a weekly rule for a weekly class */
export async function addSessions(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const courseId = Number(formData.get("courseId"));
  const data = await getCourse(courseId);
  if (!data) return { error: "Fant ikke kurset." };
  const start = parseTime(text(formData, "start", 5));
  const end = parseTime(text(formData, "end", 5));
  if (start === null || end === null || end <= start) return { error: "Skriv tidene som 18:00 og 21:00, og slutt etter start." };
  const from = text(formData, "date", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return { error: "Velg en dato." };
  let rows: { startsAt: Date; endsAt: Date }[];
  if (formData.get("weekly") === "on") {
    const to = text(formData, "until", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return { error: "Velg siste dato for de ukentlige gangene." };
    const weekday = ((new Date(`${from}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    rows = weeklySessions({ weekday, startMin: start, durationMin: end - start, from, to });
  } else {
    const startsAt = osloToUtc(from, start);
    rows = [{ startsAt, endsAt: new Date(startsAt.getTime() + (end - start) * 60_000) }];
  }
  if (!rows.length) return { error: "Ingen datoer i perioden." };
  if (rows.some((r) => r.startsAt.getTime() < Date.now())) return { error: "En gang kan ikke være tilbake i tid." };
  await getDb().insert(schema.courseSessions).values(rows.map((r) => ({ courseId, ...r })));
  await refresh(data.course.slug);
  return { ok: rows.length === 1 ? "Lagt til." : `${rows.length} ganger lagt til.` };
}

/** Removes a session nobody has signed up for; one with participants is cancelled instead (with the money back) */
export async function removeSession(formData: FormData): Promise<void> {
  const admin = await guard();
  const db = getDb();
  const courseId = Number(formData.get("courseId"));
  const sessionId = Number(formData.get("sessionId"));
  const data = await getCourse(courseId);
  if (!data) return;
  const signups = await db
    .select({ id: schema.courseSignups.id })
    .from(schema.courseSignups)
    .where(and(eq(schema.courseSignups.sessionId, sessionId), inArray(schema.courseSignups.status, ["held", "offered", "confirmed", "waitlist"])));
  // A series counts its participants on the course: a session of a series with people on it is cancelled, not removed
  const seriesWithPeople = data.course.kind === "rekke" && data.course.seatsTaken > 0;
  if (!signups.length && !seriesWithPeople) await db.delete(schema.courseSessions).where(and(eq(schema.courseSessions.id, sessionId), eq(schema.courseSessions.courseId, courseId)));
  else if (data.course.kind === "rekke") await db.update(schema.courseSessions).set({ cancelledAt: new Date() }).where(eq(schema.courseSessions.id, sessionId));
  else await cancelCourseSession(courseId, sessionId, admin.email);
  await refresh(data.course.slug);
}

/** Cancels the whole course: unpublished, everyone gets the money back and an e-mail */
export async function cancelCourse(formData: FormData): Promise<void> {
  const admin = await guard();
  const courseId = Number(formData.get("courseId"));
  const data = await getCourse(courseId);
  if (!data) return;
  await cancelCourseSession(courseId, null, admin.email);
  await refresh(data.course.slug);
}

/** The business takes someone off: the money back, whatever the deadline */
export async function removeParticipant(formData: FormData): Promise<void> {
  const admin = await guard();
  const id = Number(formData.get("signupId"));
  await cancelSignup(id, admin.email);
  revalidatePath("/admin/kurs", "layout");
}
