import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { findSlots, getBookingService } from "../../../lib/data";
import { getService, listServiceNames, listStaff } from "../../../lib/setup";
import { formatMinutes, osloParts } from "@/lib/booking/time";
import { serviceLabel } from "../../../lib/rules";
import { formatPrice } from "@/lib/utils";
import ActionForm from "@/components/admin/ActionForm";
import { inputClass } from "@/components/admin/form-styles";
import { createAdminBooking } from "../actions";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Ny time" };

const longDay = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const EXTRA = [
  { value: 0, label: "Vanlig" },
  { value: 15, label: "+15 min" },
  { value: 30, label: "+30 min" },
  { value: -15, label: "−15 min" },
];

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<{ tjeneste?: string; dag?: string; behandler?: string; ekstra?: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const params = await searchParams;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.dag ?? "") ? params.dag! : osloParts(new Date()).date;
  const staffId = Number(params.behandler) || null;
  // Longer or shorter than usual (a clinic, 2026-11-30: «utvide behandlingene selv med feks 15 min ekstra eller fjerne 15 min»)
  const extra = EXTRA.some((e) => String(e.value) === params.ekstra) ? Number(params.ekstra) : 0;
  const [services, staff, service] = await Promise.all([
    listServiceNames(),
    listStaff(),
    params.tjeneste ? getBookingService(Number(params.tjeneste)) : Promise.resolve(null),
  ]);
  const [slots, own] = service
    ? await Promise.all([findSlots(service, day, day, { staffId, admin: true, extraMin: extra }), getService(service.id).then((d) => d?.durations ?? new Map<number, number>())])
    : [[], new Map<number, number>()];
  // The length shown: the chosen person's own, or the service's (with a note when people have their own)
  const length = (staffId && own.get(staffId)) || service?.durationMin || 0;
  const lengthText = service ? `${Math.max(5, length + extra)} min${!staffId && own.size ? " (eller den enkeltes egen lengde)" : ""}` : "";
  const nameOf = (id: number) => staff.find((s) => s.id === id)?.name ?? "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/admin/booking?dag=${day}`} className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kalenderen
      </Link>
      <h1 className="text-3xl md:text-4xl">Ny time</h1>

      <form method="get" className="glass-kort rounded-[22px] grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
        <label className="text-sm">
          <span className="mb-1 block font-medium">{w.Service}</span>
          <select name="tjeneste" required defaultValue={service?.id ?? ""} className={inputClass}>
            <option value="" disabled>
              Velg
            </option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {serviceLabel(s.treatment, s.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Dato</span>
          <input type="date" name="dag" defaultValue={day} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{w.Staff}</span>
          <select name="behandler" defaultValue={staffId ?? ""} className={inputClass}>
            <option value="">Første ledige</option>
            {staff
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Lengde</span>
          <select name="ekstra" defaultValue={String(extra)} className={inputClass}>
            {EXTRA.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-secondary">
          Vis ledige tider
        </button>
      </form>

      {service && (
        <ActionForm action={createAdminBooking} submit="Bestill timen" className="glass-kort rounded-[22px] space-y-5 p-5">
          <input type="hidden" name="serviceId" value={service.id} />
          {staffId && <input type="hidden" name="staffId" value={staffId} />}
          {extra !== 0 && <input type="hidden" name="extra" value={extra} />}
          <fieldset>
            <legend className="mb-1 font-medium first-letter:uppercase">
              {longDay.format(new Date(`${day}T12:00:00Z`))}: {service.name}, {lengthText}, {formatPrice(service.priceOre / 100)}
            </legend>
            {slots.length === 0 ? (
              <p className="text-sm text-foreground/70">
                Ingen ledige tider denne dagen. Sjekk at {w.theStaff} har arbeidstid, kan bestilles for dette og har tilgang til {w.resources}{" "}
                det trenger.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {slots.map((s) => (
                  <label key={s.start.toISOString()} className="cursor-pointer">
                    <input type="radio" name="start" value={s.start.toISOString()} required className="peer sr-only" />
                    <span
                      className="block rounded-full border px-3 py-1.5 text-sm peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                      title={s.staffIds.map(nameOf).join(", ")}
                    >
                      {formatMinutes(s.minutes)}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Kundens navn</span>
              <input name="name" required maxLength={120} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Telefon</span>
              <input name="phone" type="tel" maxLength={30} className={inputClass} />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="mb-1 block font-medium">E-post</span>
              <input name="email" type="email" maxLength={200} className={inputClass} />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="mb-1 block font-medium">Beskjed (ikke helseopplysninger)</span>
              <textarea name="message" rows={2} maxLength={500} className={`${inputClass} h-auto py-2`} />
            </label>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
