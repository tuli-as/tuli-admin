import Link from "@/components/admin/Link";
import { StatusBadge } from "@/components/admin/page-kit";
import { Plus, Trash2 } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getBookingRules } from "../../../lib/settings";
import { STEP_CHOICES } from "../../../lib/rules";
import { listClosedDays, listResources, listServicesByTreatment, listStaff } from "../../../lib/setup";
import { formatPrice } from "@/lib/utils";
import { getWords } from "@/lib/tenant/get-words";
import { onlineMethods } from "../../../lib/payment";
import ConfirmSubmit from "../ConfirmSubmit";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import {
  quickSetupBooking,
  addClosedDay,
  createServicesFromPrices,
  deleteClosedDay,
  deleteResource,
  newService,
  saveResource,
  saveRules,
  toggleResource,
} from "./actions";

export const metadata = { title: "Timebestilling: oppsett" };


const dayFormat = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Section({ id, title, intro, children }: { id: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-tittel`} className="glass-kort rounded-[22px] p-5">
      <h2 id={`${id}-tittel`} className="font-serif text-2xl">
        {title}
      </h2>
      <p className="mb-4 mt-1 text-sm text-foreground/70">{intro}</p>
      {children}
    </section>
  );
}

export default async function BookingSetupPage({ searchParams }: { searchParams: Promise<{ klar?: string; sjekk?: string }> }) {
  await requireAdminPage();
  // The industry's words: a salon has «ansatte» and «stoler», a clinic «behandlere» and «maskiner» (words.ts)
  const w = await getWords();
  const paymentLabel = { optional: "Kunden velger", required: "Betal ved bestilling", none: `Betal ${w.atPlace}` };
  const [staff, resources, treatments, closedDays, rules, methods] = await Promise.all([
    listStaff(),
    listResources(),
    listServicesByTreatment(),
    listClosedDays(),
    getBookingRules(),
    onlineMethods(),
  ]);
  const online = methods.card || methods.vipps;
  const { klar, sjekk } = await searchParams;
  const toCheck = Number(sjekk) || 0;
  // «Sett opp booking» while nothing can be booked yet (simulering 2026-11-28: many steps for a salon)
  const anyPublished = treatments.some((t) => t.services.some((sv) => sv.published));
  const showQuick = !anyPublished;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl">Timebestilling: oppsett</h1>
        <p className="mt-2 text-sm text-foreground/70">
          {w.StaffPlural}, arbeidstid, {w.resources}, og hva kundene kan bestille. Kundene ser bare det som er publisert og har minst
          én {w.staff}.
        </p>
      </div>

      {klar && (
        <p role="status" className="rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          Timebestillingen er satt opp. Sjekk arbeidstiden og varigheten på det kundene kan bestille under, og endre det som ikke
          stemmer.
          {toCheck > 0 &&
            ` ${toCheck === 1 ? "Ett valg" : `${toCheck} valg`} hadde ingen varighet i prisen, og står som «Ikke publisert» med 30 minutter til du har sjekket ${toCheck === 1 ? "det" : "dem"}.`}
        </p>
      )}

      {showQuick && (
        <section aria-labelledby="kom-i-gang-booking" className="rounded-2xl border border-primary/30 bg-accent/40 p-5 shadow-sm">
          <h2 id="kom-i-gang-booking" className="text-xl font-semibold">Sett opp timebestilling</h2>
          {treatments.length === 0 ? (
            <p className="mt-2 text-sm text-foreground/75">
              Legg inn {w.services} med priser først, så lager vi det kundene kan bestille fra dem.{" "}
              <Link href="/admin/behandlinger/ny" className="font-medium underline underline-offset-2">
                Ny {w.service}
              </Link>
            </p>
          ) : (
            <>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground/80">
                {staff.length === 0 && <li>Legger deg inn som {w.staff}, med arbeidstid mandag til fredag 09–17.</li>}
                <li>
                  Lager ett valg per pris på {treatments.length === 1 ? treatments[0].name : `alle ${treatments.length} ${w.services}`}, med varigheten som står i prisen eller under Varighet («60 min», «2 timer»).
                </li>
                <li>Publiserer dem, så kundene kan bestille med en gang. Valg uten varighet venter til du har sjekket dem.</li>
              </ul>
              <form action={quickSetupBooking} className="mt-4">
                <button type="submit" className="h-10 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                  Sett opp timebestilling
                </button>
              </form>
              <p className="mt-2 text-xs text-foreground/60">Alt kan endres etterpå her på siden.</p>
            </>
          )}
        </section>
      )}

      <Section id="behandlere" title={w.StaffPlural} intro={`De kundene kan bestille time hos, med arbeidstid, fravær og ${w.services}.`}>
        {staff.length === 0 ? (
          <p className="mb-3 text-sm text-foreground/65">Ingen {w.staffPlural} ennå.</p>
        ) : (
          <ul className="mb-3 divide-y rounded-xl border">
            {staff.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/booking/oppsett/behandler/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-background/60">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color || "#B9A68C" }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{s.name}</span>
                    {s.title && <span className="block text-sm text-foreground/65">{s.title}</span>}
                  </span>
                  {!s.active && <StatusBadge tone="neutral">Ikke aktiv</StatusBadge>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/admin/booking/oppsett/behandler/ny" className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
          <Plus className="h-4 w-4" aria-hidden /> Ny {w.staff}
        </Link>
      </Section>

      <Section
        id="ressurser"
        title={w.Resources}
        intro={w.resourceNote}
      >
        {resources.length > 0 && (
          <ul className="mb-4 divide-y rounded-xl border">
            {resources.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{r.name}</span> <span className="text-foreground/65">· {r.kind}</span>
                </span>
                {/* A status and a button that says what it does (simulering 2026-12-01: «I bruk» looked like a label) */}
                {!r.active && <StatusBadge tone="neutral">Ikke i bruk</StatusBadge>}
                <form action={toggleResource}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="active" value={String(!r.active)} />
                  <button type="submit" className="rounded-full border px-3 py-1 text-xs hover:bg-secondary">
                    {r.active ? "Ta ut av bruk" : "Ta i bruk"}
                  </button>
                </form>
                <form action={deleteResource}>
                  <input type="hidden" name="id" value={r.id} />
                  <ConfirmSubmit
                    question={`Slette ${r.name}? Er den brukt av timer, tas den ut av bruk i stedet.`}
                    className="rounded-full p-1.5 text-foreground/60 hover:bg-secondary hover:text-foreground"
                    label={
                      <>
                        <Trash2 className="h-4 w-4" aria-hidden />
                        <span className="sr-only">Slett {r.name}</span>
                      </>
                    }
                  />
                </form>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={saveResource} submit="Legg til" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Navn</span>
            <input name="name" required maxLength={80} placeholder={w.resourceExample} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Type</span>
            <input name="kind" required maxLength={60} placeholder={w.resourceTypeExample} list="ressurstyper" className={inputClass} />
            <datalist id="ressurstyper">
              {[...new Set(resources.map((r) => r.kind))].map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </label>
        </ActionForm>
      </Section>

      {/* Not «Tjenester»: that is the price list in the menu (simulering 2026-11-29, V8) */}
      <Section
        id="tjenester"
        title="Det kundene kan bestille"
        intro={`Laget fra ${w.Services} i menyen: hver pris blir ett valg, med varigheten som står i prisen. «Lag fra prisene» lager ett valg per pris, som ikke publiseres før du har sjekket varigheten.`}
      >
        <div className="space-y-4">
          {treatments.map((t) => (
            <div key={t.id} className="rounded-xl border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background/60 px-4 py-2.5">
                <span className="font-medium">
                  {t.name}
                  {t.duration && <span className="font-normal text-foreground/65"> · {t.duration}</span>}
                </span>
                <span className="flex gap-3 text-sm">
                  <form action={createServicesFromPrices}>
                    <input type="hidden" name="treatmentId" value={t.id} />
                    <button type="submit" className="text-foreground/70 hover:text-foreground hover:underline">
                      Lag fra prisene
                    </button>
                  </form>
                  <form action={newService}>
                    <input type="hidden" name="treatmentId" value={t.id} />
                    <button type="submit" className="inline-flex items-center gap-1 text-foreground/70 hover:text-foreground hover:underline">
                      <Plus className="h-3.5 w-3.5" aria-hidden /> Ny
                    </button>
                  </form>
                </span>
              </div>
              {t.services.length === 0 ? (
                <p className="px-4 py-2.5 text-sm text-foreground/60">Ingenting å bestille ennå.</p>
              ) : (
                <ul className="divide-y">
                  {t.services.map((s) => (
                    <li key={s.id}>
                      <Link href={`/admin/booking/oppsett/tjeneste/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-background/60">
                        <span className="min-w-0 flex-1 font-medium">{s.name}</span>
                        <span className="text-foreground/70">
                          {s.durationMin} min{s.bufferMin ? ` + ${s.bufferMin} min pause` : ""} · {formatPrice(s.priceOre / 100)} ·{" "}
                          {paymentLabel[s.onlinePayment]}
                        </span>
                        {!s.published && <StatusBadge tone="neutral">Ikke publisert</StatusBadge>}
                        {s.published && !online && s.onlinePayment === "required" && <StatusBadge tone="warn">Skjult: krever betaling på nett</StatusBadge>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section id="stengt" title="Stengte dager" intro={`Helligdager og andre dager hele ${w.place} er stengt. Ferie og fravær for én ${w.staff} legges inn på ${w.theStaff}.`}>
        {closedDays.length > 0 && (
          <ul className="mb-4 divide-y rounded-xl border">
            {closedDays.map((d) => (
              <li key={d.day} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium first-letter:uppercase">{dayFormat.format(new Date(`${d.day}T12:00:00Z`))}</span>
                  {d.reason && <span className="text-foreground/65"> · {d.reason}</span>}
                </span>
                <form action={deleteClosedDay}>
                  <input type="hidden" name="day" value={d.day} />
                  <button type="submit" className="rounded-full p-1.5 text-foreground/60 hover:bg-secondary hover:text-foreground" aria-label="Åpne dagen igjen">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={addClosedDay} submit="Steng" className="grid gap-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Fra</span>
            <input type="date" name="day" required className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Til (valgfritt)</span>
            <input type="date" name="until" className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Grunn (valgfritt)</span>
            <input name="reason" maxLength={80} placeholder="Juledag" className={inputClass} />
          </label>
        </ActionForm>
      </Section>

      <Section id="regler" title="Regler" intro="Gjelder alt kundene kan bestille.">
        <ActionForm action={saveRules} submit="Lagre reglene" className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Avstand mellom tidene kunden ser</span>
            <select name="stepMin" defaultValue={rules.stepMin} className={inputClass}>
              {STEP_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {m} minutter
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Minste varsel (timer)</span>
            <input name="minNoticeHours" type="number" min={0} max={168} step="0.5" defaultValue={rules.minNoticeHours} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Hvor langt fram kundene kan bestille (dager)</span>
            <input name="maxDaysAhead" type="number" min={1} max={365} defaultValue={rules.maxDaysAhead} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Avbestillingsfrist (timer før)</span>
            <input name="cancelHours" type="number" min={0} max={168} defaultValue={rules.cancelHours} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Gebyr ved ikke møtt eller sen avbestilling (kr)</span>
            <input name="noShowFee" type="number" min={0} step="1" defaultValue={rules.noShowFeeOre / 100} className={inputClass} />
            <span className="mt-1 block text-xs text-foreground/60">0 betyr ingen gebyr.</span>
          </label>
        </ActionForm>
      </Section>
    </div>
  );
}
