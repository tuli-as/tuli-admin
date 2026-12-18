import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { getCourse, listSignups } from "../../../api/data";
import { seatsLeft } from "../../../lib/rules";
import { formatPrice } from "@/lib/utils";
import CourseForm from "../CourseForm";
import SessionForm from "../SessionForm";
import { cancelCourse, removeParticipant, removeSession } from "../actions";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Kurs" };

const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const time = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const STATUS = {
  confirmed: { label: "Påmeldt", tone: "ok" },
  held: { label: "Betaler nå", tone: "info" },
  offered: { label: "Har fått tilbud", tone: "info" },
  waitlist: { label: "Venteliste", tone: "warn" },
  cancelled: { label: "Avmeldt", tone: "neutral" },
  refunded: { label: "Avmeldt, betalt tilbake", tone: "neutral" },
} as const;

export default async function CoursePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ny?: string }> }) {
  await requireAdminPage();
  const [{ id }, { ny }, w] = await Promise.all([params, searchParams, getWords()]);
  const data = await getCourse(Number(id));
  if (!data) notFound();
  const { course, sessions } = data;
  const signups = await listSignups(course.id);
  const active = signups.filter((s) => s.status !== "cancelled" && s.status !== "refunded");
  const series = course.kind === "rekke";
  const live = sessions.filter((s) => !s.cancelledAt);
  // Who is on what: the whole course for a series, otherwise per session
  const groups = series ? [{ key: "alle", title: "Deltakere", session: null as (typeof sessions)[number] | null, people: active }] : live.map((s) => ({ key: String(s.id), title: day.format(s.startsAt), session: s, people: active.filter((p) => p.sessionId === s.id) }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        back={{ href: "/admin/kurs", label: "Kurs" }}
        title={course.title}
        summary={course.published ? "Publisert: kundene kan melde seg på." : "Ikke publisert ennå: legg til datoene, og huk av «Publisert»."}
        actions={
          course.published ? (
            <a href={`/kurs/${course.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
              Se kurset <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : undefined
        }
        className="mb-0"
      />
      {ny && <p role="status" className="rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">Kurset er laget. Legg til datoene under, og publiser når det er klart.</p>}

      <section className="glass-kort rounded-[22px] p-5" aria-labelledby="ganger">
        <h2 id="ganger" className="text-xl font-semibold">{series ? "Gangene" : "Datoer"}</h2>
        {live.length === 0 ? (
          <p className="mt-2 text-sm text-foreground/65">Ingen datoer ennå.</p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {live.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {day.format(s.startsAt)}–{time.format(s.endsAt)}
                  {!series && <span className="ml-2 text-foreground/60">{seatsLeft(course.capacity, s.seatsTaken)} ledige av {course.capacity}</span>}
                </span>
                <form action={removeSession}>
                  <input type="hidden" name="courseId" value={course.id} />
                  <input type="hidden" name="sessionId" value={s.id} />
                  <button type="submit" className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:text-danger" aria-label={`Fjern ${day.format(s.startsAt)}`}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> {s.seatsTaken > 0 ? "Avlys" : "Fjern"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {series && <p className="mt-2 text-sm text-foreground/65">{seatsLeft(course.capacity, course.seatsTaken)} ledige av {course.capacity} plasser på hele kursrekken.</p>}
        <div className="mt-4 border-t pt-4">
          <SessionForm courseId={course.id} weeklyDefault={course.kind === "fast"} />
        </div>
      </section>

      {groups.map((g) => (
        <section key={g.key} className="glass-kort rounded-[22px] p-5">
          <h2 className="text-xl font-semibold">{g.title}</h2>
          {g.people.length === 0 ? (
            <p className="mt-2 text-sm text-foreground/65">Ingen påmeldte ennå.</p>
          ) : (
            <ul className="mt-3 divide-y text-sm">
              {g.people.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block font-medium">{p.customerName}</span>
                    <span className="block text-foreground/60">
                      {p.customerEmail}
                      {p.customerPhone && ` · ${p.customerPhone}`}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <StatusBadge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusBadge>
                    {p.paidOre > 0 && <span className="tabular-nums text-foreground/70">{formatPrice(p.paidOre / 100)}</span>}
                    <form action={removeParticipant}>
                      <input type="hidden" name="signupId" value={p.id} />
                      <button type="submit" className="text-xs text-foreground/60 underline-offset-2 hover:text-danger hover:underline">
                        {p.paidOre > 0 ? "Meld av og betal tilbake" : "Meld av"}
                      </button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <CourseForm
        initial={{
          id: course.id,
          kind: course.kind as "enkelt" | "rekke" | "fast",
          title: course.title,
          description: course.description,
          location: course.location,
          price: String(course.priceOre / 100),
          vatRate: course.vatRate,
          capacity: String(course.capacity),
          cancelHours: String(course.cancelHours),
          published: course.published,
        }}
        locked={signups.length > 0}
        titleExample={w.courseExample}
      />

      {active.length > 0 && (
        <form action={cancelCourse} className="rounded-2xl border border-danger-line bg-danger-soft p-5 text-sm">
          <input type="hidden" name="courseId" value={course.id} />
          <p className="font-medium text-danger">Avlys hele kurset</p>
          <p className="mt-1 text-foreground/75">
            {/* A free course has no money to give back (simulering 2026-11-29, V14) */}
            {active.some((s) => s.paidOre > 0 || s.giftCardOre > 0) ? "Alle påmeldte får pengene tilbake og en e-post" : "Alle påmeldte får en e-post"}, ventelisten
            tømmes, og kurset tas av nettsiden.
          </p>
          <button type="submit" className="mt-3 h-9 rounded-full bg-danger px-4 font-medium text-white hover:bg-danger/90">Avlys kurset</button>
        </form>
      )}
    </div>
  );
}
