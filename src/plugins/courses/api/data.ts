import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { courseSlug, seatsOnCourse, type Kind } from "../lib/rules";

// Courses, their sessions and their sign-ups in the business's own database (docs/kurs.md).

export type Course = typeof schema.courses.$inferSelect;
export type CourseSession = typeof schema.courseSessions.$inferSelect;
export type CourseSignup = typeof schema.courseSignups.$inferSelect;

/** The statuses that hold a seat */
export const HOLDS_SEAT = ["held", "confirmed", "offered"] as const;

export async function getCourse(id: number): Promise<{ course: Course; sessions: CourseSession[] } | null> {
  const db = getDb();
  const [course] = await db.select().from(schema.courses).where(eq(schema.courses.id, id));
  if (!course) return null;
  const sessions = await db.select().from(schema.courseSessions).where(eq(schema.courseSessions.courseId, id)).orderBy(asc(schema.courseSessions.startsAt));
  return { course, sessions };
}

export async function getCourseBySlug(slug: string) {
  const [row] = await getDb().select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, slug));
  return row ? getCourse(row.id) : null;
}

/** Every course with its sessions, the newest first (admin), or the published ones with a session ahead (site) */
export async function listCourses({ published = false } = {}): Promise<{ course: Course; sessions: CourseSession[] }[]> {
  const db = getDb();
  const [rows, sessions] = await Promise.all([
    db.select().from(schema.courses).where(published ? eq(schema.courses.published, true) : undefined).orderBy(desc(schema.courses.createdAt)),
    db.select().from(schema.courseSessions).orderBy(asc(schema.courseSessions.startsAt)),
  ]);
  const all = rows.map((course) => ({ course, sessions: sessions.filter((s) => s.courseId === course.id && !s.cancelledAt) }));
  if (!published) return all;
  const now = Date.now();
  return all
    .filter(({ course, sessions }) => (seatsOnCourse(course.kind as Kind) ? (sessions[0]?.startsAt.getTime() ?? 0) > now : sessions.some((s) => s.startsAt.getTime() > now)))
    .sort((a, b) => (a.sessions.find((s) => s.startsAt.getTime() > now)?.startsAt.getTime() ?? 0) - (b.sessions.find((s) => s.startsAt.getTime() > now)?.startsAt.getTime() ?? 0));
}

export async function listSignups(courseId: number): Promise<CourseSignup[]> {
  return getDb().select().from(schema.courseSignups).where(eq(schema.courseSignups.courseId, courseId)).orderBy(asc(schema.courseSignups.createdAt));
}

export async function getSignup(id: number): Promise<CourseSignup | null> {
  const [row] = await getDb().select().from(schema.courseSignups).where(eq(schema.courseSignups.id, id));
  return row ?? null;
}

export async function getSignupByPublicId(publicId: string): Promise<CourseSignup | null> {
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return null;
  const [row] = await getDb().select().from(schema.courseSignups).where(eq(schema.courseSignups.publicId, publicId));
  return row ?? null;
}

export async function listMySignups(userId: string): Promise<CourseSignup[]> {
  if (!userId) return [];
  return getDb().select().from(schema.courseSignups).where(eq(schema.courseSignups.customerUserId, userId)).orderBy(desc(schema.courseSignups.createdAt));
}

/** A free address from the title */
export async function freeSlug(title: string, exceptId?: number): Promise<string> {
  const base = courseSlug(title);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [clash] = await getDb().select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.slug, slug));
    if (!clash || clash.id === exceptId) return slug;
  }
}

// ---- Seats: one conditional update, so the last seat goes to one person only ----

/** Takes a seat on the course (series) or the session; false when it is full */
export async function takeSeat(course: Pick<Course, "id" | "kind" | "capacity">, sessionId: number | null): Promise<boolean> {
  const db = getDb();
  if (seatsOnCourse(course.kind as Kind)) {
    const rows = await db
      .update(schema.courses)
      .set({ seatsTaken: sql`${schema.courses.seatsTaken} + 1` })
      .where(and(eq(schema.courses.id, course.id), sql`${schema.courses.seatsTaken} < ${schema.courses.capacity}`))
      .returning({ id: schema.courses.id });
    return rows.length > 0;
  }
  if (!sessionId) return false;
  const rows = await db
    .update(schema.courseSessions)
    .set({ seatsTaken: sql`${schema.courseSessions.seatsTaken} + 1` })
    .where(
      and(
        eq(schema.courseSessions.id, sessionId),
        eq(schema.courseSessions.courseId, course.id),
        isNull(schema.courseSessions.cancelledAt),
        sql`${schema.courseSessions.seatsTaken} < (select capacity from courses where id = ${course.id})`,
      ),
    )
    .returning({ id: schema.courseSessions.id });
  return rows.length > 0;
}

/** Gives a seat back */
export async function releaseSeat(course: Pick<Course, "id" | "kind">, sessionId: number | null): Promise<void> {
  const db = getDb();
  if (seatsOnCourse(course.kind as Kind)) {
    await db.update(schema.courses).set({ seatsTaken: sql`greatest(${schema.courses.seatsTaken} - 1, 0)` }).where(eq(schema.courses.id, course.id));
  } else if (sessionId) {
    await db.update(schema.courseSessions).set({ seatsTaken: sql`greatest(${schema.courseSessions.seatsTaken} - 1, 0)` }).where(eq(schema.courseSessions.id, sessionId));
  }
}

/**
 * Moves a sign-up from one status to another, only if it is still in the one expected (so a webhook
 * and the return page, or two cron runs, never both act). The row when it moved, or null.
 */
export async function moveSignup(id: number, from: readonly CourseSignup["status"][], set: Partial<typeof schema.courseSignups.$inferInsert>): Promise<CourseSignup | null> {
  const [row] = await getDb()
    .update(schema.courseSignups)
    .set({ ...set, updatedAt: new Date() })
    .where(and(eq(schema.courseSignups.id, id), inArray(schema.courseSignups.status, [...from])))
    .returning();
  return row ?? null;
}

/** The first on the waitlist for this course or session */
export async function firstWaiting(courseId: number, sessionId: number | null): Promise<CourseSignup | null> {
  const [row] = await getDb()
    .select()
    .from(schema.courseSignups)
    .where(
      and(
        eq(schema.courseSignups.courseId, courseId),
        sessionId ? eq(schema.courseSignups.sessionId, sessionId) : isNull(schema.courseSignups.sessionId),
        eq(schema.courseSignups.status, "waitlist"),
      ),
    )
    .orderBy(asc(schema.courseSignups.createdAt))
    .limit(1);
  return row ?? null;
}

/** Held sign-ups and offers that have run out */
export async function expiredHolds(now = new Date()): Promise<CourseSignup[]> {
  const db = getDb();
  return db
    .select()
    .from(schema.courseSignups)
    .where(
      sql`(${schema.courseSignups.status} = 'held' and ${schema.courseSignups.holdExpiresAt} < ${now}) or (${schema.courseSignups.status} = 'offered' and ${schema.courseSignups.offerExpiresAt} < ${now})`,
    );
}

/** Confirmed sign-ups whose session (or first session) starts within the next day, not reminded yet */
export async function dueReminders(now = new Date()): Promise<{ signup: CourseSignup; startsAt: Date }[]> {
  const db = getDb();
  const until = new Date(now.getTime() + 24 * 3_600_000);
  const rows = await db
    .select({ signup: schema.courseSignups, startsAt: schema.courseSessions.startsAt })
    .from(schema.courseSignups)
    .innerJoin(
      schema.courseSessions,
      sql`${schema.courseSessions.id} = coalesce(${schema.courseSignups.sessionId}, (select id from course_sessions s where s.course_id = ${schema.courseSignups.courseId} and s.cancelled_at is null order by s.starts_at limit 1))`,
    )
    .where(and(eq(schema.courseSignups.status, "confirmed"), isNull(schema.courseSignups.reminderSentAt), gt(schema.courseSessions.startsAt, now), sql`${schema.courseSessions.startsAt} <= ${until}`));
  return rows;
}

/** Marks the reminder as sent, once: the row when this call claimed it */
export async function claimReminder(id: number): Promise<CourseSignup | null> {
  const [row] = await getDb()
    .update(schema.courseSignups)
    .set({ reminderSentAt: new Date() })
    .where(and(eq(schema.courseSignups.id, id), eq(schema.courseSignups.status, "confirmed"), isNull(schema.courseSignups.reminderSentAt)))
    .returning();
  return row ?? null;
}
