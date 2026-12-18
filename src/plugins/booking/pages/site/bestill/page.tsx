import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Clock, Moon, Sparkles, Sun, Sunrise } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCustomer } from "@/lib/auth/customer";
import { findSlots, getBookingService, knownPhone, listBookableServices, staffForService } from "../../../lib/data";
import { addDays, formatMinutes, osloParts } from "@/lib/booking/time";
import { onlineMethods } from "../../../lib/payment";
import { hasModule } from "@/lib/tenant/context";
import { getBookingRules } from "../../../lib/settings";
import { cn, formatPrice } from "@/lib/utils";

/** «Gratis» for a choice that costs nothing (simulering 2026-12-01: a free consultation said «0 kr») */
const priceText = (ore: number) => (ore === 0 ? "Gratis" : formatPrice(ore / 100));
import BookForm from "./BookForm";
import { getWords } from "@/lib/tenant/get-words";


export const metadata: Metadata = {
  title: "Bestill time",
  description: "Velg hva du vil bestille og en ledig tid, og bestill time på nett.",
  alternates: { canonical: "/bestill" },
};

const DAYS_SHOWN = 7;
const dayName = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Oslo" });
const clockTime = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const asDate = (d: string) => new Date(`${d}T12:00:00Z`);
const weekdayShort = new Intl.DateTimeFormat("nb-NO", { weekday: "short", timeZone: "UTC" });
/** Parts of the day the times are grouped in (Ryan 2026-11-30, from the customer test) */
const PARTS = [
  { label: "Formiddag", until: 12 * 60, icon: Sunrise },
  { label: "Ettermiddag", until: 17 * 60, icon: Sun },
  { label: "Kveld", until: 24 * 60, icon: Moon },
];
const monthOnly = new Intl.DateTimeFormat("nb-NO", { month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

type Params = { behandling?: string; tjeneste?: string; behandler?: string; fra?: string; dag?: string; tid?: string; avbrutt?: string };

function query(p: Params) {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => Boolean(e[1])));
  return `/bestill${q.size ? `?${q}` : ""}`;
}

async function Steps({ step }: { step: 1 | 2 | 3 }) {
  const labels = [(await getWords()).Service, "Tid", "Bekreft"];
  return (
    <ol className="mb-8 flex flex-wrap gap-2 text-sm" aria-label="Steg">
      {labels.map((label, i) => (
        <li
          key={label}
          aria-current={step === i + 1 ? "step" : undefined}
          className={cn("rounded-full border px-3 py-1", step === i + 1 ? "border-foreground bg-foreground text-background" : step > i + 1 ? "text-foreground/70" : "text-foreground/45")}
        >
          {i + 1}. {label}
        </li>
      ))}
    </ol>
  );
}

export default async function BookingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const [found, methods] = await Promise.all([
    params.tjeneste ? getBookingService(Number(params.tjeneste), { published: true }) : Promise.resolve(null),
    onlineMethods(),
  ]);
  const online = methods.card || methods.vipps;
  // A service that must be paid when booked cannot be booked while online payment is unavailable
  const service = found && (online || found.onlinePayment !== "required") ? found : null;

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-foreground/60">Timebestilling</p>
        <h1 className="mb-6 font-serif text-5xl font-normal tracking-tight">Bestill time</h1>
        {service ? (
          params.tid ? (
            <Confirm params={params} service={service} online={online} methods={methods} />
          ) : (
            <PickTime params={params} service={service} />
          )
        ) : (
          <PickService params={params} online={online} />
        )}
      </div>
    </div>
  );
}

/**
 * One treatment: a row that opens (several), or a plain heading with the choices under it (only one, when the
 * page is opened for a treatment). React does not keep `open` on <details> through hydration, so one is no <details>.
 */
function Group({ single, children }: { single: boolean; children: React.ReactNode }) {
  return single ? (
    <section className="group">{children}</section>
  ) : (
    // Every other row a touch darker, so the eye keeps its line (Ryan 2026-11-30)
    <details name="behandling" className="group border-b last:border-b-0 even:bg-foreground/[0.035]">
      {children}
    </details>
  );
}

function Summary({ single, children }: { single: boolean; children: React.ReactNode }) {
  const look = "flex items-center gap-4 px-5 py-4";
  return single ? (
    <div className={look}>{children}</div>
  ) : (
    <summary className={`${look} cursor-pointer list-none hover:bg-secondary/40 [&::-webkit-details-marker]:hidden`}>{children}</summary>
  );
}

async function PickService({ params, online }: { params: Params; online: boolean }) {
  const w = await getWords();
  const all = (await listBookableServices()).filter((r) => online || r.service.onlinePayment !== "required");
  const only = params.behandling ? all.filter((r) => r.treatmentSlug === params.behandling) : [];
  const rows = only.length ? only : all;
  const groups = [...new Set(rows.map((r) => r.treatmentSlug))].map((slug) => rows.filter((r) => r.treatmentSlug === slug));

  return (
    <>
      <Steps step={1} />
      {rows.length === 0 ? (
        <div className="rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
          <CalendarCheck className="mx-auto h-8 w-8 text-primary" aria-hidden />
          <p className="mt-4 font-serif text-2xl">Ingen {w.services} kan bestilles på nett ennå</p>
          <p className="mt-2 text-foreground/70">Ta kontakt med {w.place} for å bestille time.</p>
          <Button asChild className="mt-6 rounded-full">
            <Link href="/kontakt">Kontakt oss</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {only.length > 0 && (
            <Link href="/bestill" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Alle {w.services}
            </Link>
          )}
          {/* The treatments first, closed: a tap opens one and closes the others (Ryan 2026-11-30: «kan vi ha
              kollaps av kategoriene sik at man ser kategoriene først»). Open from the start when there is one. */}
          <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            {groups.map((group) => {
              // «fra» the lowest that costs something (a free check-up is not the price of the treatment)
              const paid = group.map((g) => g.service.priceOre).filter((p) => p > 0);
              const from = paid.length ? Math.min(...paid) : 0;
              const same = paid.every((p) => p === from) && paid.length === group.length;
              return (
                <Group key={group[0].treatmentSlug} single={groups.length === 1}>
                  <Summary single={groups.length === 1}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg leading-snug font-semibold">{group[0].treatmentName}</span>
                      <span className="mt-0.5 block text-sm text-foreground/65">
                        {group.length === 1 ? "1 valg" : `${group.length} valg`} · {from === 0 ? "Gratis" : `${same ? "" : "fra "}${formatPrice(from / 100)}`}
                      </span>
                    </span>
                    {groups.length > 1 && <ChevronDown className="h-5 w-5 shrink-0 text-foreground/50 transition-transform group-open:rotate-180" aria-hidden />}
                  </Summary>
                  <ul className="divide-y border-t bg-background/40">
                    {group.map(({ service: s }) => (
                      <li key={s.id}>
                        <Link href={query({ tjeneste: String(s.id) })} className="flex items-center gap-4 py-4 pr-5 pl-8 hover:bg-secondary/40">
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium">{s.name}</span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-sm text-foreground/65">
                              <Clock className="h-3.5 w-3.5" aria-hidden /> {s.durationMin} min
                            </span>
                          </span>
                          <span className="font-medium tabular-nums">{priceText(s.priceOre)}</span>
                          <ChevronRight className="h-4 w-4 text-foreground/50" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Group>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

async function PickTime({ params, service }: { params: Params; service: NonNullable<Awaited<ReturnType<typeof getBookingService>>> }) {
  const w = await getWords();
  const today = osloParts(new Date()).date;
  const from = params.fra && /^\d{4}-\d{2}-\d{2}$/.test(params.fra) && params.fra > today ? params.fra : today;
  const to = addDays(from, DAYS_SHOWN - 1);
  const staffId = Number(params.behandler) || null;
  const [staff, slots] = await Promise.all([staffForService(service.id), findSlots(service, from, to, { staffId })]);
  const days = [...new Set(slots.map((s) => s.date))];
  const week = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(from, i));
  // The day shown: the one asked for when it has free times, else the first that has
  const day = params.dag && days.includes(params.dag) ? params.dag : days[0];
  const base = { tjeneste: String(service.id), behandler: staffId ? String(staffId) : undefined };
  // A week without free times: the first free time in the eight weeks after, to jump to
  const next = days.length ? null : (await findSlots(service, addDays(to, 1), addDays(to, 56), { staffId }))[0] ?? null;
  const chosen = staffId ? staff.find((s) => s.id === staffId) : undefined;
  const length = chosen?.durationMin || service.durationMin;
  const daySlots = day ? slots.filter((s) => s.date === day) : [];
  // «november 2026», «november – desember 2026», or across a new year «desember 2026 – januar 2027»
  const [m1, m2] = [from, to].map((d) => monthOnly.format(asDate(d)));
  const [y1, y2] = [from, to].map((d) => d.slice(0, 4));
  const months = m1 === m2 ? `${m1} ${y1}` : y1 === y2 ? `${m1} – ${m2} ${y2}` : `${m1} ${y1} – ${m2} ${y2}`;

  return (
    <>
      <Steps step={2} />
      {params.avbrutt && (
        <p role="status" className="mb-4 rounded-2xl border bg-card px-5 py-4 text-sm">
          Betalingen ble avbrutt, og tiden er ledig igjen. Velg en tid for å prøve på nytt.
        </p>
      )}

      {/* What is being booked, short, with the way back (Ryan 2026-11-30: «gjøre denne skjermen penere og mere brukervennlig») */}
      <div className="mb-6 flex items-center gap-4 rounded-2xl border bg-card px-5 py-4 shadow-sm">
        <div className="min-w-0 flex-1">
          <p className="leading-snug font-semibold">{service.name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-foreground/65">
            <Clock className="h-3.5 w-3.5" aria-hidden /> {length} min · {priceText(service.priceOre)}
          </p>
        </div>
        <Link href="/bestill" className="shrink-0 rounded-full border px-3.5 py-1.5 text-sm hover:bg-secondary" aria-label={`Bytt ${w.service}`}>
          Bytt
        </Link>
      </div>

      {staff.length > 1 && (
        <fieldset className="mb-6">
          <legend className="mb-2.5 text-sm font-medium">Hvem vil du til?</legend>
          <div className="flex flex-wrap gap-2">
            {[{ id: 0, name: "Første ledige" }, ...staff].map((s) => {
              const active = (staffId ?? 0) === s.id;
              return (
                <Link
                  key={s.id}
                  href={query({ ...base, behandler: s.id ? String(s.id) : undefined, fra: params.fra, dag: params.dag })}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-sm transition-colors",
                    active ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/40"
                  )}
                >
                  {"image" in s && s.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.image} alt="" className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    <span
                      className={cn("grid h-7 w-7 place-items-center rounded-full text-xs font-semibold", active ? "bg-background/15" : "bg-secondary text-foreground/70")}
                      aria-hidden
                    >
                      {s.id ? s.name.charAt(0).toUpperCase() : <Sparkles className="h-3.5 w-3.5" />}
                    </span>
                  )}
                  {s.name}
                </Link>
              );
            })}
          </div>
          {/* The one chosen: photo and a few words (Ryan 2026-11-30) */}
          {chosen && (chosen.image || chosen.bio || chosen.title) && (
            <div className="mt-4 flex items-start gap-4 rounded-2xl border bg-card p-4 animate-in fade-in slide-in-from-top-1 duration-300">
              {chosen.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chosen.image} alt={chosen.name} className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
              ) : (
                <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-secondary font-serif text-3xl text-foreground/70" aria-hidden>
                  {chosen.name.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 pt-1">
                <p className="font-semibold">{chosen.name}</p>
                {chosen.title && <p className="text-sm text-foreground/65">{chosen.title}</p>}
                {chosen.bio && <p className="mt-2 text-sm leading-relaxed text-foreground/80">{chosen.bio}</p>}
              </div>
            </div>
          )}
        </fieldset>
      )}

      <section aria-label="Velg dag og tid" className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-medium first-letter:uppercase">{months}</p>
          <nav aria-label="Velg uke" className="flex items-center gap-1.5">
            {from > today ? (
              <Link href={query({ ...base, fra: addDays(from, -DAYS_SHOWN) })} className="grid h-9 w-9 place-items-center rounded-full border hover:bg-secondary" aria-label="Forrige uke">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Link>
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-full border text-foreground/25" aria-hidden>
                <ChevronLeft className="h-4 w-4" />
              </span>
            )}
            <Link href={query({ ...base, fra: addDays(from, DAYS_SHOWN) })} className="grid h-9 w-9 place-items-center rounded-full border hover:bg-secondary" aria-label="Neste uke">
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </nav>
        </div>

        {/* The week's days; a dot where there are free times (Ryan 2026-11-30) */}
        <ul className="grid grid-cols-7 gap-1" aria-label="Dager">
          {week.map((d) => {
            const n = slots.filter((s) => s.date === d).length;
            const active = d === day;
            const label = `${dayName.format(asDate(d))}: ${n ? `${n} ledige tider` : "ingen ledige tider"}`;
            const inner = (
              <>
                <span className="text-[11px] tracking-wide uppercase opacity-70">{weekdayShort.format(asDate(d)).replace(".", "")}</span>
                <span className="text-lg leading-none font-semibold tabular-nums">{Number(d.slice(8))}</span>
                <span className={cn("h-1.5 w-1.5 rounded-full", n ? (active ? "bg-background" : "bg-[#287351]") : "bg-transparent")} aria-hidden />
              </>
            );
            const box = "flex flex-col items-center gap-1.5 rounded-xl py-2.5 text-center";
            return (
              <li key={d}>
                {n ? (
                  <Link
                    href={query({ ...base, fra: params.fra, dag: d })}
                    aria-label={label}
                    aria-current={active ? "date" : undefined}
                    className={cn(box, active ? "bg-foreground text-background" : "hover:bg-secondary")}
                  >
                    {inner}
                  </Link>
                ) : (
                  <span aria-label={label} className={cn(box, "text-foreground/30")}>
                    {inner}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-4 border-t pt-4">
          {!day ? (
            <div className="py-6 text-center">
              <p className="text-foreground/70">Ingen ledige tider denne uken.</p>
              {next ? (
                <Link
                  href={query({ ...base, fra: next.date, dag: next.date })}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-foreground px-5 py-2.5 text-sm text-background hover:opacity-90"
                >
                  Første ledige: {shortDate.format(asDate(next.date))} kl. {formatMinutes(next.minutes)} <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              ) : (
                <p className="mt-2 text-sm text-foreground/60">Ingen ledige tider de neste to månedene. Ta kontakt med {w.place}.</p>
              )}
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 className="font-medium first-letter:uppercase">{dayName.format(asDate(day))}</h2>
                <span className="text-sm text-foreground/60">{daySlots.length} ledige</span>
              </div>
              <div className="space-y-5">
                {PARTS.map((part, i) => {
                  const after = i ? PARTS[i - 1].until : 0;
                  const times = daySlots.filter((s) => s.minutes >= after && s.minutes < part.until);
                  if (!times.length) return null;
                  return (
                    <div key={part.label}>
                      <p className="mb-2 flex items-center gap-1.5 text-sm text-foreground/65">
                        <part.icon className="h-4 w-4" aria-hidden /> {part.label}
                      </p>
                      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                        {times.map((s) => (
                          <li key={s.start.toISOString()}>
                            <Link
                              href={query({ ...base, tid: s.start.toISOString() })}
                              className="grid h-11 place-items-center rounded-xl border bg-background text-sm font-medium tabular-nums transition-colors hover:border-foreground hover:bg-foreground hover:text-background"
                            >
                              {formatMinutes(s.minutes)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}

async function Confirm({
  params,
  service,
  online,
  methods,
}: {
  params: Params;
  service: NonNullable<Awaited<ReturnType<typeof getBookingService>>>;
  online: boolean;
  methods: { card: boolean; vipps: boolean };
}) {
  const start = new Date(params.tid!);
  const staffId = Number(params.behandler) || null;
  const valid = !Number.isNaN(start.getTime());
  const { date, minutes } = valid ? osloParts(start) : { date: "", minutes: 0 };
  const [slots, staff, customer] = await Promise.all([
    valid ? findSlots(service, date, date, { staffId }) : Promise.resolve([]),
    staffForService(service.id),
    getCustomer(),
  ]);
  const slot = slots.find((s) => s.minutes === minutes);
  const back = query({ tjeneste: String(service.id), behandler: staffId ? String(staffId) : undefined, fra: date, dag: date });
  const here = query(params);

  if (!slot) {
    return (
      <>
        <Steps step={2} />
        <p className="mb-4 rounded-2xl border bg-card px-5 py-6 text-foreground/80">Tiden er ikke ledig lenger. Velg en annen tid.</p>
        <Button asChild className="rounded-full">
          <Link href={back}>Se ledige tider</Link>
        </Button>
      </>
    );
  }

  const [phone, giftCards, rules] = await Promise.all([
    customer ? knownPhone(customer.id).then((p) => p.replace(/^\+47/, "")) : Promise.resolve(""),
    hasModule("giftCards"),
    getBookingRules(),
  ]);
  const payment = !online || service.onlinePayment === "none" ? "clinic" : service.onlinePayment === "required" ? "online" : "choice";
  // «Første ledige»: the one the booking will go to, the first free at this time (createBooking takes the same),
  // so the customer sees who, and the end time is that person's (simulering 2026-12-01: the step said nobody)
  const who = staff.find((s) => s.id === (staffId ?? slot.staffIds[0]));
  const length = who?.durationMin || service.durationMin;
  const end = new Date(start.getTime() + length * 60_000);
  // Outside the deadline the customer can cancel on the web later
  const cancellable = start.getTime() - new Date().getTime() >= rules.cancelHours * 3600_000;
  const w = await getWords();
  return (
    <>
      <Steps step={3} />
      {/* The booking as the customer will remember it, and the form (Ryan 2026-11-30: «kan vi gjøre bekreft-steget penere») */}
      <div className="grid gap-5 md:grid-cols-[1fr_1.1fr] md:items-start">
        <section aria-labelledby="din-time" className="rounded-2xl border bg-card p-5 shadow-sm md:sticky md:top-24">
          <p id="din-time" className="text-xs font-medium tracking-wide text-foreground/60 uppercase">
            Din time
          </p>
          <p className="mt-2 text-2xl leading-tight font-semibold first-letter:uppercase">{longDate.format(start)}</p>
          <p className="mt-0.5 text-lg tabular-nums text-foreground/80">
            {clockTime.format(start)}–{clockTime.format(end)}
          </p>

          <div className="mt-5 space-y-3 border-t pt-4 text-sm">
            <p className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-foreground/50" aria-hidden />
              <span>
                <span className="block font-medium">{service.name}</span>
                <span className="text-foreground/65">
                  {length} min · {priceText(service.priceOre)}
                </span>
              </span>
            </p>
            {who && (
              <p className="flex items-center gap-3">
                {who.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={who.image} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-foreground/70" aria-hidden>
                    {who.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span>
                  <span className="block font-medium">{who.name}</span>
                  {(who.title || !staffId) && (
                    <span className="text-foreground/65">{[who.title, !staffId && "første ledige"].filter(Boolean).join(" · ")}</span>
                  )}
                </span>
              </p>
            )}
            {rules.cancelHours > 0 && (
              <p className="flex items-start gap-3 text-foreground/70">
                <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#287351]" aria-hidden />
                {/* A time inside the deadline cannot be cancelled on the web, so do not promise it */}
                {cancellable
                  ? `Gratis avbestilling frem til ${rules.cancelHours} ${rules.cancelHours === 1 ? "time" : "timer"} før.`
                  : `Timen er mindre enn ${rules.cancelHours} ${rules.cancelHours === 1 ? "time" : "timer"} unna, så den kan ikke avbestilles på nett.`}
              </p>
            )}
          </div>

          <Link href={back} className="mt-5 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm hover:bg-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Endre tid
          </Link>
        </section>

        <section aria-labelledby="opplysninger" className="rounded-2xl border bg-card p-5 shadow-sm">
          {customer ? (
            <>
              <h2 id="opplysninger" className="text-lg font-semibold">
                Dine opplysninger
              </h2>
              <div className="mt-3 mb-5 flex items-center gap-3 rounded-xl bg-secondary/50 px-3 py-2.5 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-background text-xs font-semibold" aria-hidden>
                  {(customer.name || customer.email).charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{customer.name}</span>
                  <span className="block truncate text-foreground/65">{customer.email}</span>
                </span>
              </div>
              <BookForm
                serviceId={service.id}
                staffId={staffId}
                start={start.toISOString()}
                phone={phone}
                payment={payment}
                methods={methods}
                giftCards={giftCards}
                price={formatPrice(service.priceOre / 100)}
                email={customer.email}
                words={w}
              />
            </>
          ) : (
            <>
              <h2 id="opplysninger" className="text-lg font-semibold">
                Logg inn for å bestille
              </h2>
              <p className="mt-2 text-sm text-foreground/70">Med en konto får du bekreftelse på e-post og kan se og avbestille timene dine selv.</p>
              <Button asChild size="lg" className="mt-5 w-full rounded-full">
                <Link href={`/konto/logg-inn?neste=${encodeURIComponent(here)}`}>Logg inn eller lag konto</Link>
              </Button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
