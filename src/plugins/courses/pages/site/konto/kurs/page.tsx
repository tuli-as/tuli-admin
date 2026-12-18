import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireCustomer } from "@/lib/auth/customer";
import { getCourse, listMySignups } from "../../../../api/data";
import { canCancel, cancelDeadline, startOf, type Kind } from "../../../../lib/rules";
import { syncPaidSession } from "@/lib/stripe/checkout";
import { getWords } from "@/lib/tenant/get-words";
import { formatPrice } from "@/lib/utils";
import CourseActionForm from "../../kurs/CourseActionForm";
import { cancelMineAction } from "../../kurs/actions";

export const metadata: Metadata = { title: "Mine kurs", robots: { index: false, follow: false } };

/** The time of this request (outside the component, as the pages do: rendering stays pure) */
const nowMs = () => Date.now();

const day = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const STATUS = { confirmed: "Påmeldt", held: "Venter på betaling", offered: "Ledig plass til deg: betal for å få den", waitlist: "På venteliste", cancelled: "Avmeldt", refunded: "Avmeldt, betalt tilbake" } as const;

export default async function MyCoursesPage({ searchParams }: { searchParams: Promise<{ pameldt?: string; betaling?: string; avmeldt?: string }> }) {
  const customer = await requireCustomer("/konto/kurs");
  const { betaling, avmeldt } = await searchParams;
  // Back from Stripe: confirm the payment now rather than wait for the webhook
  if (betaling?.startsWith("cs_")) await syncPaidSession(betaling).catch((error) => console.error("[kurs] sync on return failed", { error: String(error) }));
  const w = await getWords();
  const signups = await listMySignups(customer.id);
  const rows = await Promise.all(
    signups.map(async (s) => {
      const data = await getCourse(s.courseId);
      const live = data?.sessions.filter((x) => !x.cancelledAt) ?? [];
      const starts = data ? startOf(data.course.kind as Kind, live.find((x) => x.id === s.sessionId) ?? null, live) : null;
      return { s, data, starts };
    }),
  );
  const now = nowMs();
  const upcoming = rows.filter((r) => r.starts && r.starts.getTime() > now && ["confirmed", "held", "offered", "waitlist"].includes(r.s.status));
  const earlier = rows.filter((r) => !upcoming.includes(r));

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/konto" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Min konto
        </Link>
        <h1 className="mb-6 font-serif text-5xl font-normal tracking-tight">Mine kurs</h1>
        {avmeldt !== undefined && (
          <p role="status" className="mb-6 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
            Du er meldt av.{Number(avmeldt) > 0 ? ` ${formatPrice(Number(avmeldt) / 100)} betales tilbake, vanligvis innen 3–10 dager.` : ""}
          </p>
        )}
        {upcoming.length === 0 && <p className="text-foreground/70">Du er ikke påmeldt noen kommende kurs. <Link href="/kurs" className="underline">Se kursene</Link></p>}
        <ul className="space-y-4">
          {upcoming.map(({ s, data, starts }) => {
            const open = data && starts ? canCancel(starts, data.course.cancelHours) : false;
            return (
              <li key={s.id} className="rounded-2xl border bg-card p-5 shadow-sm">
                <p className="font-serif text-2xl">{s.courseTitle}</p>
                {starts && <p className="mt-1 text-sm first-letter:uppercase">{day.format(starts)}</p>}
                <p className="mt-1 text-sm text-foreground/70">{STATUS[s.status]}{s.paidOre > 0 ? ` · betalt ${formatPrice(s.paidOre / 100)}` : ""}</p>
                {s.status === "offered" && (
                  <Link href={`/kurs/betal/${s.publicId}`} className="mt-3 inline-block rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground">
                    Betal og få plassen
                  </Link>
                )}
                <div className="mt-4 max-w-xs">
                  {s.status === "confirmed" && !open ? (
                    <p className="text-xs text-foreground/60">Fristen for å melde seg av er gått ut. Ta kontakt med {w.place} hvis du ikke kan komme.</p>
                  ) : (
                    <CourseActionForm action={cancelMineAction} submit={s.status === "waitlist" ? "Gå av ventelisten" : s.paidOre > 0 ? "Meld meg av og få pengene tilbake" : "Meld meg av"} variant="outline">
                      <input type="hidden" name="signupId" value={s.id} />
                    </CourseActionForm>
                  )}
                  {s.status === "confirmed" && open && data && starts && <p className="mt-2 text-xs text-foreground/60">Fram til {day.format(cancelDeadline(starts, data.course.cancelHours))}.</p>}
                </div>
              </li>
            );
          })}
        </ul>
        {earlier.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 font-serif text-2xl">Tidligere</h2>
            <ul className="divide-y rounded-2xl border bg-card text-sm">
              {earlier.map(({ s, starts }) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                  <span>{s.courseTitle}{starts ? ` · ${day.format(starts)}` : ""}</span>
                  <span className="text-foreground/60">{STATUS[s.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
