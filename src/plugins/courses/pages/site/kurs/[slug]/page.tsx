import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCustomer } from "@/lib/auth/customer";
import { knownPhone } from "@/plugins/booking/api";
import { getCourseBySlug } from "../../../../api/data";
import { bookable, cancelDeadline, seatsLeft } from "../../../../lib/rules";
import { formatPrice } from "@/lib/utils";
import CourseActionForm from "../CourseActionForm";
import { signUpAction } from "../actions";


/** The time of this request (outside the component, as the pages do: rendering stays pure) */
const nowMs = () => Date.now();

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await getCourseBySlug((await params).slug);
  return data?.course.published ? { title: data.course.title, description: data.course.description.slice(0, 160) } : {};
}

const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const time = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const deadline = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCourseBySlug(slug);
  if (!data || !data.course.published) notFound();
  const { course } = data;
  const sessions = data.sessions.filter((s) => !s.cancelledAt);
  const now = nowMs();
  const customer = await getCustomer();
  const phone = customer ? (await knownPhone(customer.id)).replace(/^\+47/, "") : "";
  const series = course.kind === "rekke";
  const ahead = sessions.filter((s) => s.startsAt.getTime() > now);
  const price = course.priceOre ? formatPrice(course.priceOre / 100) : "Gratis";
  const here = `/kurs/${slug}`;

  const signUp = (sessionId: number | null, full: boolean) =>
    customer ? (
      <CourseActionForm action={signUpAction} submit={full ? "Sett meg på venteliste" : course.priceOre ? `Meld meg på, ${price}` : "Meld meg på"} variant={full ? "outline" : "default"}>
        <input type="hidden" name="courseId" value={course.id} />
        {sessionId && <input type="hidden" name="sessionId" value={sessionId} />}
        {full && <input type="hidden" name="waitlist" value="1" />}
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Mobilnummer</span>
          <input name="phone" inputMode="tel" autoComplete="tel" defaultValue={phone} className="h-11 w-full rounded-xl border bg-background px-3" />
        </label>
      </CourseActionForm>
    ) : (
      <Button asChild size="lg" className="w-full rounded-full">
        <Link href={`/konto/logg-inn?neste=${encodeURIComponent(here)}`}>Logg inn for å melde deg på</Link>
      </Button>
    );

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/kurs" className="mb-4 inline-block text-sm text-foreground/70 hover:text-foreground">
          ← Alle kurs
        </Link>
        <h1 className="font-serif text-5xl font-normal tracking-tight text-balance">{course.title}</h1>
        <p className="mt-3 text-lg">
          {price}
          {course.kind === "fast" ? " per gang" : series && sessions.length > 1 ? ` for alle ${sessions.length} gangene` : ""}
        </p>
        {course.location && (
          <p className="mt-1 flex items-center gap-1.5 text-foreground/70">
            <MapPin className="h-4 w-4" aria-hidden /> {course.location}
          </p>
        )}
        {course.description && <div className="mt-6 whitespace-pre-line leading-relaxed text-foreground/85">{course.description}</div>}

        {series ? (
          <section className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-serif text-2xl">Gangene</h2>
            <ul className="mt-3 space-y-1 text-sm">
              {sessions.map((s) => (
                <li key={s.id} className="first-letter:uppercase">
                  {day.format(s.startsAt)}–{time.format(s.endsAt)}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-foreground/70">{seatsLeft(course.capacity, course.seatsTaken) === 1 ? "1 ledig plass." : seatsLeft(course.capacity, course.seatsTaken) ? `${seatsLeft(course.capacity, course.seatsTaken)} ledige plasser.` : "Det er fullt, men du kan stå på venteliste."}</p>
            <div className="mt-4 max-w-sm">
              {bookable(sessions[0]?.startsAt ?? null, course.published) ? signUp(null, seatsLeft(course.capacity, course.seatsTaken) === 0) : <p className="text-sm text-foreground/70">Påmeldingen er stengt.</p>}
            </div>
            {sessions[0] && course.cancelHours > 0 && <p className="mt-3 text-xs text-foreground/60">Du kan melde deg av{course.priceOre ? " og få pengene tilbake" : ""} fram til {deadline.format(cancelDeadline(sessions[0].startsAt, course.cancelHours))}.</p>}
          </section>
        ) : (
          <section className="mt-8 space-y-3">
            <h2 className="font-serif text-2xl">{ahead.length > 1 ? "Velg en dato" : "Dato"}</h2>
            {ahead.length === 0 && <p className="text-sm text-foreground/70">Ingen kommende datoer.</p>}
            {ahead.map((s) => {
              const left = seatsLeft(course.capacity, s.seatsTaken);
              return (
                <div key={s.id} className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:grid-cols-[1fr_16rem] sm:items-start">
                  <div>
                    <p className="font-medium first-letter:uppercase">
                      {day.format(s.startsAt)}–{time.format(s.endsAt)}
                    </p>
                    <p className="text-sm text-foreground/70">{left ? (left === 1 ? "1 ledig plass" : `${left} ledige plasser`) : "Fullt, venteliste"}</p>
                    {course.cancelHours > 0 && <p className="mt-2 text-xs text-foreground/60">{course.priceOre ? "Avmelding med pengene tilbake" : "Avmelding"} fram til {deadline.format(cancelDeadline(s.startsAt, course.cancelHours))}.</p>}
                  </div>
                  {signUp(s.id, left === 0)}
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
