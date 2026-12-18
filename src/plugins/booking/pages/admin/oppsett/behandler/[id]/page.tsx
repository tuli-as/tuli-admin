import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Trash2 } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getStaffMember, listServiceNames, listStaff, upcomingBookingsFor } from "../../../../../lib/setup";
import { DEFAULT_HOURS, serviceLabel, WEEKDAYS } from "../../../../../lib/rules";
import { addDays, formatMinutes, osloParts } from "@/lib/booking/time";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import StaffPhoto from "./StaffPhoto";
import ConfirmSubmit from "../../../ConfirmSubmit";
import { addAbsence, deleteAbsence, deleteStaff, saveStaff } from "../../actions";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Timebestilling: oppsett" };

const COLORS = ["#B9A68C", "#8FA58A", "#8EA3B8", "#C4949A", "#A99CC4", "#C9A66B"];

const when = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const day = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "4. jan. 2027 – 6. jan. 2027 (hele dager)" when it starts and ends at midnight, else with times */
function absenceText(startsAt: Date, endsAt: Date): string {
  const start = osloParts(startsAt);
  const end = osloParts(endsAt);
  if (start.minutes === 0 && end.minutes === 0) {
    const first = day.format(new Date(`${start.date}T12:00:00Z`));
    const last = day.format(new Date(`${addDays(end.date, -1)}T12:00:00Z`));
    return first === last ? `${first} (hele dagen)` : `${first} – ${last} (hele dager)`;
  }
  return `${when.format(startsAt)} – ${when.format(endsAt)}`;
}

export default async function StaffPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lagret?: string }>;
}) {
  await requireAdminPage();
  const w = await getWords();
  const [{ id }, { lagret }] = await Promise.all([params, searchParams]);
  const isNew = id === "ny";
  const data = isNew ? null : await getStaffMember(Number(id));
  if (!isNew && !data) notFound();
  const [services, everyone, upcoming] = await Promise.all([listServiceNames(), listStaff(), isNew ? Promise.resolve([]) : upcomingBookingsFor(Number(id))]);
  const member = data?.member;
  // A new person gets a colour nobody has yet (simulering 2026-12-01: everyone got the first one)
  const taken = new Set(everyone.map((s) => s.color));
  const freeColor = COLORS.find((c) => !taken.has(c)) ?? COLORS[everyone.length % COLORS.length];
  const onShifts = member?.schedule === "vakter";

  // A new person starts with Monday to Friday 09–17, as «Sett opp timebestilling» gives
  const hoursFor = (weekday: number) =>
    (data?.hours ?? DEFAULT_HOURS)
      .filter((h) => h.weekday === weekday)
      .map((h) => `${formatMinutes(h.startMin)}-${formatMinutes(h.endMin)}`)
      .join(", ");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin/booking/oppsett#behandlere" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Oppsett
      </Link>
      <h1 className="text-3xl md:text-4xl">{member?.name ?? `Ny ${w.staff}`}</h1>
      {lagret && (
        <p role="status" className="rounded-2xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          {w.theStaff.charAt(0).toUpperCase() + w.theStaff.slice(1)} er lagret.
        </p>
      )}

      {member && !member.active && upcoming.length > 0 && (
        <section role="alert" className="rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-sm">
          <p className="font-medium">
            {upcoming.length === 1
              ? `${member.name} er ikke aktiv, men har en time framover. Kunden har fortsatt timen. Flytt den til en annen, eller avbestill den, så kunden får beskjed.`
              : `${member.name} er ikke aktiv, men har ${upcoming.length} timer framover. Kundene har fortsatt timene. Flytt dem til en annen, eller avbestill dem, så kundene får beskjed.`}
          </p>
          <ul className="mt-2 space-y-1">
            {upcoming.slice(0, 10).map((b) => (
              <li key={b.id}>
                <Link href={`/admin/booking/time/${b.id}`} className="underline underline-offset-2">
                  {when.format(b.startsAt)} · {b.serviceName} · {b.customerName || "uten navn"}
                </Link>
              </li>
            ))}
            {upcoming.length > 10 && <li className="text-foreground/65">og {upcoming.length - 10} til</li>}
          </ul>
        </section>
      )}

      <ActionForm action={saveStaff} submit="Lagre" className="glass-kort rounded-[22px] space-y-5 p-5">
        {member && <input type="hidden" name="id" value={member.id} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Navn</span>
            <input name="name" required maxLength={80} defaultValue={member?.name} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Tittel (vises for kundene)</span>
            <input name="title" maxLength={80} defaultValue={member?.title} placeholder={w.titleExample} className={inputClass} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">E-post (valgfritt)</span>
            <input name="email" type="email" maxLength={200} defaultValue={member?.email} className={inputClass} />
          </label>
          <div className="text-sm sm:col-span-2">
            <span className="mb-1 block font-medium">Bilde (vises for kundene)</span>
            <StaffPhoto initial={member?.image ?? ""} name={member?.name ?? "behandler"} />
          </div>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block font-medium">Kort om {member?.name ?? w.theStaff} (vises for kundene, valgfritt)</span>
            <textarea
              name="bio"
              maxLength={400}
              rows={3}
              defaultValue={member?.bio}
              placeholder={`For eksempel: ${w.titleExample || "Utdannet"} med 10 års erfaring.`}
              className={inputClass}
            />
          </label>
          <fieldset className="text-sm">
            <legend className="mb-1 font-medium">Farge i kalenderen</legend>
            <div className="flex flex-wrap gap-2 pt-1">
              {COLORS.map((c, i) => (
                <label key={c} className="cursor-pointer">
                  <input type="radio" name="color" value={c} defaultChecked={member ? member.color === c : c === freeColor} className="peer sr-only" />
                  <span
                    className="block h-8 w-8 rounded-full ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                    style={{ backgroundColor: c }}
                  />
                  <span className="sr-only">Farge {i + 1}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={member?.active ?? true} className="h-4 w-4" />
          Aktiv (kan bestilles)
        </label>

        {/* Fixed hours every week, or own shifts per date (a clinic, 2026-11-30: «vi bestemmer selv når vi starter og slutter») */}
        <div className="group space-y-4">
          <fieldset>
            <legend className="mb-2 font-medium">Arbeidstid</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { value: "uke", title: "Fast hver uke", text: "De samme tidene hver uke." },
                { value: "vakter", title: "Egne vakter", text: "Tidene legges inn uke for uke, dato for dato." },
              ].map((o) => (
                <label key={o.value} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-foreground has-[:checked]:bg-card">
                  <input type="radio" name="schedule" value={o.value} defaultChecked={(member?.schedule ?? "uke") === o.value} className="mt-0.5 h-4 w-4" />
                  <span>
                    <span className="block font-medium">{o.title}</span>
                    <span className="text-foreground/65">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="group-has-[[value=vakter]:checked]:hidden">
            <legend className="mb-1 text-sm font-medium">Tidene hver uke</legend>
            <p className="mb-3 text-sm text-foreground/65">Skriv for eksempel 09:00-16:00, eller 09:00-11:30, 12:00-16:00 med lunsj. Tomt betyr fri.</p>
            <div className="grid gap-2">
              {WEEKDAYS.map((day, i) => (
                <label key={day} className="grid grid-cols-[6rem_1fr] items-center gap-3 text-sm">
                  <span>{day}</span>
                  <input name={`hours_${i + 1}`} defaultValue={hoursFor(i + 1)} placeholder="Fri" className={inputClass} />
                </label>
              ))}
            </div>
          </fieldset>
          <p className="hidden rounded-xl bg-secondary/60 px-4 py-3 text-sm text-foreground/75 group-has-[[value=vakter]:checked]:block">
            Kundene kan bare bestille innenfor vaktene. {onShifts ? "Vaktene legges inn under Timebestilling → Vakter, også fra mobilen." : "Trykk Lagre, så kan vaktene legges inn under Timebestilling → Vakter."}
          </p>
        </div>

        <fieldset>
          <legend className="mb-1 font-medium">Kan bestilles for</legend>
          {services.length === 0 ? (
            <p className="text-sm text-foreground/65">Lag det kundene kan bestille under Oppsett først.</p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {services.map((s) => (
                <label key={s.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="services" value={s.id} defaultChecked={isNew || data?.serviceIds.includes(s.id)} className="mt-0.5 h-4 w-4" />
                  <span>{serviceLabel(s.treatment, s.name)}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </ActionForm>

      {member && data && (
        <>
          {onShifts && (
            <Link
              href={`/admin/booking/vakter?behandler=${member.id}`}
              className="glass-kort flex items-center justify-between gap-4 rounded-[22px] p-5 hover:bg-secondary/40"
            >
              <span>
                <span className="block font-serif text-2xl">Vakter</span>
                <span className="mt-1 block text-sm text-foreground/70">Legg inn tidene {member.name} jobber, uke for uke. Det går også fra mobilen.</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
            </Link>
          )}

          <section aria-labelledby="fravaer" className="glass-kort rounded-[22px] p-5">
            <h2 id="fravaer" className="font-serif text-2xl">
              Ferie og fravær
            </h2>
            <p className="mb-4 mt-1 text-sm text-foreground/70">Kundene kan ikke bestille hos {member.name} i disse periodene.</p>
            {data.absences.length > 0 && (
              <ul className="mb-4 divide-y rounded-xl border">
                {data.absences.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      {absenceText(a.startsAt, a.endsAt)}
                      {a.reason && <span className="text-foreground/65"> · {a.reason}</span>}
                    </span>
                    <form action={deleteAbsence}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="staffId" value={member.id} />
                      <button type="submit" className="rounded-full p-1.5 text-foreground/60 hover:bg-secondary hover:text-foreground" aria-label="Slett fraværet">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={addAbsence} submit="Legg inn fravær" className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="staffId" value={member.id} />
              <label className="text-sm">
                <span className="mb-1 block font-medium">Fra dato</span>
                <input type="date" name="fromDate" required className={inputClass} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">Fra klokken (tomt = hele dagen)</span>
                <input name="fromTime" placeholder="00:00" className={inputClass} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">Til dato</span>
                <input type="date" name="toDate" className={inputClass} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium">Til klokken (tomt = hele dagen)</span>
                <input name="toTime" placeholder="24:00" className={inputClass} />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block font-medium">Grunn (bare i admin)</span>
                <input name="reason" maxLength={80} placeholder="Ferie" className={inputClass} />
              </label>
            </ActionForm>
          </section>

          <form action={deleteStaff}>
            <input type="hidden" name="id" value={member.id} />
            <ConfirmSubmit
              className="text-sm text-destructive hover:underline"
              label={`Slett ${w.theStaff} (har ${w.theStaff} timer, blir den satt som ikke aktiv i stedet)`}
              question={upcoming.length ? `${member.name} har ${upcoming.length} ${upcoming.length === 1 ? "time" : "timer"} framover, som blir stående. Slette likevel?` : `Slette ${member.name}?`}
            />
          </form>
        </>
      )}
    </div>
  );
}
