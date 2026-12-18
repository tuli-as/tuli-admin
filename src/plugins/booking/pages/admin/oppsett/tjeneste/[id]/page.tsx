import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getService, listStaff, resourceKinds } from "../../../../../lib/setup";
import ConfirmSubmit from "../../../ConfirmSubmit";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import { deleteService, saveService } from "../../actions";
import { getWords } from "@/lib/tenant/get-words";
import { onlineMethods } from "../../../../../lib/payment";

export const metadata = { title: "Timebestilling: oppsett" };

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const { id } = await params;
  const [data, staff, kinds, methods] = await Promise.all([getService(Number(id)), listStaff(), resourceKinds(), onlineMethods()]);
  const online = methods.card || methods.vipps;
  if (!data) notFound();
  const { service, treatment } = data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin/booking/oppsett#tjenester" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Oppsett
      </Link>
      <div>
        {treatment && (
          <p className="text-sm text-foreground/65">
            Laget fra {treatment.name} under {w.Services}
          </p>
        )}
        <h1 className="text-3xl md:text-4xl">{service.name}</h1>
      </div>

      <ActionForm action={saveService} submit="Lagre" className="glass-kort rounded-[22px] space-y-5 p-5">
        <input type="hidden" name="id" value={service.id} />
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Navn (vises for kundene)</span>
          <input name="name" required maxLength={120} defaultValue={service.name} className={inputClass} />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Varighet (min)</span>
            <input name="durationMin" type="number" required min={5} max={600} step={5} defaultValue={service.durationMin} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Pause etter (min)</span>
            <input name="bufferMin" type="number" min={0} max={240} step={5} defaultValue={service.bufferMin} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Pris (kr)</span>
            <input name="price" inputMode="decimal" required defaultValue={service.priceOre / 100} className={inputClass} />
          </label>
        </div>
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-medium">Betaling</legend>
          <div className="space-y-1.5">
            {(
              [
                ["optional", `Kunden velger: betal nå eller ${w.atPlace}`],
                ["required", "Betal ved bestilling"],
                ["none", `Betal ${w.atPlace}`],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="radio" name="onlinePayment" value={value} defaultChecked={service.onlinePayment === value} className="h-4 w-4" />
                {label}
              </label>
            ))}
          </div>
          {/* Simulering 2026-12-01: «Betal ved bestilling» without card or Vipps took the choice off /bestill, with nothing said */}
          {!online && (
            <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-foreground/80">
              Betaling på nett er ikke satt opp ennå, så alle betaler {w.atPlace}. Med «Betal ved bestilling» vises valget ikke for kundene før det er
              satt opp under <Link href="/admin/betaling" className="underline underline-offset-2">Betaling</Link>.
            </p>
          )}
        </fieldset>
        <fieldset className="text-sm">
          <legend className="mb-1 font-medium">Trenger</legend>
          {kinds.length === 0 ? (
            <p className="text-foreground/65">Ingen {w.resources} er lagt inn under Oppsett.</p>
          ) : (
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {kinds.map((k) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" name="kinds" value={k} defaultChecked={data.kinds.includes(k)} className="h-4 w-4" />
                  Ledig {k.toLowerCase()}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <fieldset className="text-sm">
          <legend className="mb-1 font-medium">{w.StaffPlural}</legend>
          {staff.length === 0 ? (
            <p className="text-foreground/65">Legg inn {w.staffPlural} under Oppsett først.</p>
          ) : (
            <>
              <p className="mb-2 text-foreground/65">Bruker noen lengre eller kortere tid, skriv deres egen lengde. Tomt betyr varigheten over.</p>
              <div className="grid gap-2">
                {staff.map((s) => (
                  <div key={s.id} className="grid grid-cols-[1fr_8rem] items-center gap-3">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="staff" value={s.id} defaultChecked={data.staffIds.includes(s.id)} className="h-4 w-4" />
                      {s.name}
                      {!s.active && <span className="text-foreground/55">(ikke aktiv)</span>}
                    </label>
                    <label className="flex items-center gap-2">
                      <span className="sr-only">Egen lengde for {s.name} i minutter</span>
                      <input
                        name={`dur_${s.id}`}
                        type="number"
                        min={5}
                        max={600}
                        step={5}
                        defaultValue={data.durations.get(s.id) ?? ""}
                        placeholder={String(service.durationMin)}
                        className={inputClass}
                      />
                      <span className="text-foreground/60">min</span>
                    </label>
                  </div>
                ))}
              </div>
            </>
          )}
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="published" defaultChecked={service.published} className="h-4 w-4" />
          Publisert (kundene kan bestille)
        </label>
      </ActionForm>

      <form action={deleteService}>
        <input type="hidden" name="id" value={service.id} />
        <ConfirmSubmit
          className="text-sm text-destructive hover:underline"
          label="Slett fra det kundene kan bestille (timer som er bestilt, beholdes)"
          question={`Slette «${service.name}»? Timer som er bestilt, beholdes, men kan ikke flyttes etterpå.`}
        />
      </form>
    </div>
  );
}
