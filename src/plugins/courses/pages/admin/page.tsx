import Link from "@/components/admin/Link";
import { Plus } from "lucide-react";
import { EmptyState, PageAction, PageHeader } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { listCourses } from "../../api/data";
import { getDb, schema } from "@/db";
import { formatPrice } from "@/lib/utils";

export const metadata = { title: "Kurs" };

const day = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const KIND = { enkelt: "Én gang", rekke: "Kursrekke", fast: "Hver uke" } as const;

export default async function AdminCoursesPage() {
  await requireAdminPage();
  const [courses, signups] = await Promise.all([listCourses(), getDb().select({ courseId: schema.courseSignups.courseId, status: schema.courseSignups.status, paidOre: schema.courseSignups.paidOre, refundedOre: schema.courseSignups.refundedOre }).from(schema.courseSignups)]);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Kurs"
        summary="Kurs, kurskvelder og faste timer. Deltakerne betaler når de melder seg på, og det er venteliste når det er fullt."
        actions={
          <PageAction href="/admin/kurs/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Nytt kurs
          </PageAction>
        }
      />
      {courses.length === 0 ? (
        <EmptyState>
          Ingen kurs ennå.{" "}
          <Link href="/admin/kurs/ny" className="font-medium underline underline-offset-2">
            Lag det første
          </Link>
          .
        </EmptyState>
      ) : (
        <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
          {courses.map(({ course, sessions }) => {
            const mine = signups.filter((s) => s.courseId === course.id);
            const taken = mine.filter((s) => s.status === "confirmed").length;
            const waiting = mine.filter((s) => s.status === "waitlist").length;
            const income = mine.reduce((sum, s) => sum + s.paidOre - s.refundedOre, 0);
            const next = sessions.find((s) => s.startsAt.getTime() > Date.now());
            const seats = course.kind === "rekke" ? course.capacity : course.capacity * Math.max(1, sessions.length);
            return (
              <li key={course.id}>
                <Link href={`/admin/kurs/${course.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-background/60">
                  <span className="min-w-0">
                    <span className="block font-medium">{course.title}</span>
                    <span className="block text-sm text-foreground/65">
                      {KIND[course.kind as keyof typeof KIND]} · {next ? day.format(next.startsAt) : "ingen kommende ganger"}
                      {!course.published && " · ikke publisert"}
                    </span>
                  </span>
                  <span className="text-right text-sm tabular-nums">
                    <span className="block">
                      {taken} / {seats} påmeldt{waiting ? ` · ${waiting} venter` : ""}
                    </span>
                    <span className="block text-foreground/65">{formatPrice(income / 100)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
