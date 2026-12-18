import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireCustomer } from "@/lib/auth/customer";
import { getBookingByPublicId, listCustomerBookings } from "../../../../lib/data";
import { syncBookingVipps } from "../../../../lib/payment";
import { getBookingRules } from "../../../../lib/settings";
import { siteConstants } from "@/lib/tenant/site-constants";
import { formatPrice } from "@/lib/utils";
import { syncPaidSession } from "@/lib/stripe/checkout";
import CancelButton from "./CancelButton";
import { formStatus } from "@/lib/journal/forms";
import { getWords } from "@/lib/tenant/get-words";


export const metadata: Metadata = {
  title: "Mine timer",
  robots: { index: false, follow: false },
};

const when = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const clock = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const deadline = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
/** «24 timer», «1 time», «48 timer» */
const hoursText = (h: number) => `${h} ${h === 1 ? "time" : "timer"}`;

const STATUS = { held: "Venter på betaling", confirmed: "Bestilt", cancelled: "Avbestilt", no_show: "Ikke møtt", completed: "Fullført" } as const;

type Row = Awaited<ReturnType<typeof listCustomerBookings>>[number];

/** Coming bookings (soonest first) with whether the customer may still cancel, and the rest */
function split(rows: Row[], cancelHours: number) {
  const now = Date.now();
  const upcoming = rows
    .filter((r) => r.booking.startsAt.getTime() > now && (r.booking.status === "confirmed" || r.booking.status === "held"))
    .reverse()
    .map((r) => ({ ...r, canCancel: r.booking.status === "confirmed" && r.booking.startsAt.getTime() - now >= cancelHours * 3600_000 }));
  const ids = new Set(upcoming.map((r) => r.booking.id));
  return { upcoming, earlier: rows.filter((r) => !ids.has(r.booking.id)) };
}

export default async function MyBookingsPage({ searchParams }: { searchParams: Promise<{ bestilt?: string; betaling?: string; vipps?: string; avbestilt?: string }> }) {
  const w = await getWords();
  const customer = await requireCustomer("/konto/timer");
  const { bestilt, betaling, vipps, avbestilt } = await searchParams;
  // Back from Stripe: confirm the payment now rather than wait for the webhook
  if (betaling?.startsWith("cs_")) {
    await syncPaidSession(betaling).catch((error) => console.error("[booking] sync on return failed", { error: String(error) }));
  }
  // Back from Vipps (approved or not): ask Vipps now
  let vippsState: "confirmed" | "cancelled" | "pending" | null = null;
  if (vipps && bestilt) {
    const booking = await getBookingByPublicId(bestilt);
    if (booking?.vippsReference && booking.customerUserId === customer.id) {
      if (booking.status === "held") {
        vippsState = await syncBookingVipps(booking.vippsReference).catch((error) => {
          console.error("[booking] Vipps sync on return failed", { error: String(error) });
          return "pending" as const;
        });
      } else if (booking.status === "cancelled" && booking.cancelledBy === "system") {
        // The webhook got there first: the payment was not completed
        vippsState = "cancelled";
      }
    }
  }
  const [rows, rules, { PHONE, EMAIL }] = await Promise.all([listCustomerBookings(customer.id), getBookingRules(), siteConstants()]);
  const { upcoming, earlier } = split(rows, rules.cancelHours);
  const forms = await formStatus(upcoming.filter((r) => r.booking.status === "confirmed").map((r) => r.booking));

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/konto" className="mb-6 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Min konto
        </Link>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-serif text-5xl font-normal tracking-tight">Mine timer</h1>
          <Button asChild className="rounded-full">
            <Link href="/bestill">Bestill ny time</Link>
          </Button>
        </div>

        {avbestilt && (
          <p role="status" className="mb-6 rounded-2xl border bg-card px-5 py-4">
            Timen er avbestilt. Du får en bekreftelse på e-post{avbestilt === "refundert" ? ", og pengene kommer tilbake på samme måte som du betalte" : ""}.
          </p>
        )}
        {vippsState === "cancelled" && (
          <p role="status" className="mb-6 rounded-2xl border bg-card px-5 py-4">
            Betalingen i Vipps ble ikke fullført, så timen er ikke bestilt. Du kan prøve igjen.
          </p>
        )}
        {bestilt && upcoming.some((r) => r.booking.publicId === bestilt && r.booking.status === "held") && (
          <p role="status" className="mb-6 rounded-2xl border bg-card px-5 py-4">
            Vi venter på bekreftelse av betalingen. Last siden på nytt om litt.
          </p>
        )}
        {bestilt && upcoming.some((r) => r.booking.publicId === bestilt && r.booking.status === "confirmed") && (
          <p role="status" className="mb-6 rounded-2xl border border-[#C9D6C0] bg-[#EFF3EC] px-5 py-4 text-[#4C5F44]">
            Timen er bestilt. Du får en bekreftelse på e-post.
          </p>
        )}

        {upcoming.length === 0 ? (
          <div className="rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
            <CalendarCheck className="mx-auto h-8 w-8 text-primary" aria-hidden />
            <p className="mt-4 font-serif text-2xl">Ingen kommende timer</p>
            <p className="mt-2 text-foreground/70">Når du bestiller time, finner du den her.</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {upcoming.map(({ booking: b, staffName, canCancel }) => {
              return (
                <li key={b.id} className="rounded-2xl border bg-card p-5 shadow-sm md:p-6">
                  <p className="font-serif text-2xl">{b.serviceName}</p>
                  {/* With the end, so the customer sees how long it is (Ryan 2026-11-30) */}
                  <p className="mt-1 font-medium first-letter:uppercase">
                    {when.format(b.startsAt)}–{clock.format(b.endsAt)}
                  </p>
                  <p className="text-sm text-foreground/65">
                    {staffName} ·{" "}
                    {b.status === "held"
                      ? "Venter på betaling"
                      : b.payment === "online"
                        ? `Betalt ${formatPrice((b.paidOre + b.giftCardOre) / 100)}${b.giftCardOre > 0 ? " (med gavekort)" : ""}`
                        : `${formatPrice(b.priceOre / 100)}, betales ${w.atPlace}`}
                  </p>
                  {forms.get(b.id) === "mangler" && (
                    <Link href={`/skjema/${b.publicId}`} className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-secondary px-4 py-3 text-sm">
                      <span>
                        <span className="font-medium">Fyll ut egenerklæringen før timen.</span> Det tar et par minutter.
                      </span>
                      <span className="shrink-0 underline">Fyll ut</span>
                    </Link>
                  )}
                  {forms.get(b.id) === "sendt" && <p className="mt-3 text-sm text-[#4C5F44]">Egenerklæringen er sendt.</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                    <a href={`/api/booking/kalender?id=${b.publicId}`} className="rounded-full border px-4 py-2 hover:bg-secondary">
                      Legg i kalenderen
                    </a>
                    {canCancel ? (
                      <>
                        <CancelButton
                          id={b.publicId}
                          refund={b.payment === "online" && b.paidOre + b.giftCardOre > 0 ? "Du får pengene tilbake." : undefined}
                        />
                        <span className="w-full text-xs text-foreground/55 first-letter:uppercase">
                          Kan avbestilles her til {deadline.format(new Date(b.startsAt.getTime() - rules.cancelHours * 3600_000))}.
                        </span>
                      </>
                    ) : b.status === "confirmed" ? (
                      <span className="text-foreground/65">
                        {/* Say why it cannot be cancelled here (Ryan 2026-11-30); without a phone, e-mail (F9: «Ring .») */}
                        Fristen for å avbestille på nett var {hoursText(rules.cancelHours)} før timen.{" "}
                        {PHONE.trim() ? (
                          <>Vil du endre eller avbestille, ring {PHONE}.</>
                        ) : EMAIL ? (
                          <>
                            Vil du endre eller avbestille, send e-post til <a href={`mailto:${EMAIL}`} className="underline underline-offset-2">{EMAIL}</a>.
                          </>
                        ) : (
                          <>Ta kontakt med {w.place}.</>
                        )}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {earlier.length > 0 && (
          <section aria-labelledby="tidligere" className="mt-10">
            <h2 id="tidligere" className="mb-3 font-serif text-2xl">
              Tidligere og avbestilte
            </h2>
            <ul className="divide-y rounded-2xl border bg-card">
              {earlier.map(({ booking: b }) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                  <span>
                    <span className="font-medium">{b.serviceName}</span>
                    <span className="text-foreground/65"> · {when.format(b.startsAt)}</span>
                  </span>
                  <span className="text-foreground/65">{STATUS[b.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
