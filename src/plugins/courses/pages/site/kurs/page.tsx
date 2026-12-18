import type { Metadata } from "next";
import Link from "next/link";
import { listCourses } from "../../../api/data";
import { seatsLeft } from "../../../lib/rules";
import { siteConstants } from "@/lib/tenant/site-constants";
import { formatPrice } from "@/lib/utils";

// The courses and events of the business (docs/kurs.md): the ones ahead, with seats left

/** The time of this request (outside the component, as the pages do: rendering stays pure) */
const nowMs = () => Date.now();

export async function generateMetadata(): Promise<Metadata> {
  const { BRAND_NAME } = await siteConstants();
  return { title: "Kurs", description: `Kurs og arrangementer hos ${BRAND_NAME}. Se datoer og ledige plasser, og meld deg på.` };
}

const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export default async function CoursesPage() {
  const courses = await listCourses({ published: true });
  const now = nowMs();
  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-foreground/60">Kurs og arrangementer</p>
        <h1 className="mb-8 font-serif text-5xl font-normal tracking-tight">Kurs</h1>
        {courses.length === 0 ? (
          <p className="text-foreground/70">Ingen kurs er lagt ut akkurat nå. Ta gjerne kontakt.</p>
        ) : (
          <ul className="space-y-4">
            {courses.map(({ course, sessions }) => {
              const ahead = sessions.filter((s) => s.startsAt.getTime() > now);
              // A series counts its seats on the course; the others per time, so the next one (simulering
              // 2026-11-29, F7: a weekly class with 8 seats and four dates said «32 ledige plasser»)
              const left = course.kind === "rekke" ? seatsLeft(course.capacity, course.seatsTaken) : seatsLeft(course.capacity, ahead[0].seatsTaken);
              const next = course.kind === "fast" ? " neste gang" : "";
              return (
                <li key={course.id}>
                  <Link href={`/kurs/${course.slug}`} className="block rounded-2xl border bg-card p-5 shadow-sm transition-colors hover:border-primary/40">
                    <span className="font-serif text-2xl">{course.title}</span>
                    <span className="mt-1 block text-sm text-foreground/70 first-letter:uppercase">
                      {course.kind === "rekke" ? `${sessions.length} ganger, fra ${day.format(sessions[0].startsAt)}` : course.kind === "fast" ? `Hver uke, neste ${day.format(ahead[0].startsAt)}` : day.format(ahead[0].startsAt)}
                    </span>
                    <span className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-medium">
                        {course.priceOre ? formatPrice(course.priceOre / 100) : "Gratis"}
                        {course.kind === "fast" ? " per gang" : ""}
                      </span>
                      <span className={left ? "text-foreground/70" : "text-warn"}>{left ? `${left === 1 ? "1 ledig plass" : `${left} ledige plasser`}${next}` : `Fullt${next}, venteliste`}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
