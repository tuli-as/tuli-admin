import Link from "@/components/admin/Link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getBooking } from "../../../../lib/data";
import { listStaff } from "../../../../lib/setup";
import { formatMinutes, osloParts } from "@/lib/booking/time";
import { formatPrice } from "@/lib/utils";
import ActionForm from "@/components/admin/ActionForm";
import { inputClass } from "@/components/admin/form-styles";
import { changeBookingStatus, moveAdminBooking, sendFee } from "../../actions";
import ResizeBooking from "./ResizeBooking";
import CancelBooking from "./CancelBooking";
import { formatMobile } from "@/lib/phone";
import { getBookingRules } from "../../../../lib/settings";
import { feeReason } from "../../../../lib/rules";
import { getTenant } from "@/lib/tenant/context";
import { BOOKING_PAGES } from "@/plugins/registry";
import { formStatus } from "@/lib/journal/forms";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Time" };

const longDay = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

const STATUS = {
  held: "Venter på betaling",
  confirmed: "Bestilt",
  cancelled: "Avbestilt",
  no_show: "Ikke møtt",
  completed: "Møtt",
} as const;

function StatusButton({ id, status, label, tone = "" }: { id: number; status: string; label: string; tone?: string }) {
  return (
    <form action={changeBookingStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={`rounded-full border px-4 py-2 text-sm hover:bg-secondary ${tone}`}>
        {label}
      </button>
    </form>
  );
}

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ny?: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const [{ id }, { ny }] = await Promise.all([params, searchParams]);
  const [data, staff, rules, h, tenant] = await Promise.all([getBooking(Number(id)), listStaff(), getBookingRules(), headers(), getTenant()]);
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  if (!data) notFound();
  const { booking: b, resources } = data;
  const start = osloParts(b.startsAt);
  const member = staff.find((s) => s.id === b.staffId);
  const open = b.status === "confirmed" || b.status === "held";
  const past = b.startsAt < new Date();
  const form = (await formStatus([b])).get(b.id);
  // The pages of the other functions that are on about this appointment (`bookingPage` in their manifest)
  const about = BOOKING_PAGES.filter((p) => tenant.modules[p.id]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/admin/booking?dag=${start.date}`} className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kalenderen
      </Link>
      {ny && (
        <p role="status" className="rounded-2xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          Timen er bestilt.
        </p>
      )}
      <div>
        <p className="text-sm text-foreground/65">{STATUS[b.status]}</p>
        <h1 className="text-3xl md:text-4xl">{b.customerName}</h1>
      </div>

      <dl className="glass-kort rounded-[22px] grid gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-foreground/65">Tid</dt>
        <dd className="first-letter:uppercase">
          {longDay.format(b.startsAt)}, {formatMinutes(start.minutes)}–{formatMinutes(osloParts(b.endsAt).minutes)}
        </dd>
        {open && (
          <>
            <dt className="pt-2 text-foreground/65">Lengde</dt>
            <dd>
              <ResizeBooking id={b.id} length={Math.round((b.endsAt.getTime() - b.startsAt.getTime()) / 60_000)} />
            </dd>
          </>
        )}
        <dt className="text-foreground/65">Tjeneste</dt>
        <dd>
          {b.serviceName}, {formatPrice(b.priceOre / 100)}
        </dd>
        <dt className="text-foreground/65">{w.Staff}</dt>
        <dd>{member?.name ?? "–"}</dd>
        {resources.length > 0 && (
          <>
            <dt className="text-foreground/65">{w.Resources}</dt>
            <dd>{resources.join(", ")}</dd>
          </>
        )}
        <dt className="text-foreground/65">Betaling</dt>
        <dd>
          {b.payment === "clinic"
            ? `Betales ${w.atPlace}`
            : b.status === "held"
              ? "Venter på betaling på nett"
              : [
                  b.paidOre > 0 &&
                    (b.paymentProvider === "vipps"
                      ? `Vipps: ${formatPrice(b.paidOre / 100)} ${b.vippsCapturedOre > 0 ? "(trukket)" : "(reservert, trekkes når timen er gjennomført)"}`
                      : `Kort: ${formatPrice(b.paidOre / 100)}`), b.giftCardOre > 0 && `Gavekort ${b.giftCardCode}: ${formatPrice(b.giftCardOre / 100)}`]
                  .filter(Boolean)
                  .join(" · ")}
          {b.refundedOre > 0 && ` · Refundert ${formatPrice(b.refundedOre / 100)}`}
        </dd>
        {(b.customerPhone || b.customerEmail) && (
          <>
            <dt className="text-foreground/65">Kontakt</dt>
            <dd className="space-y-0.5">
              {b.customerPhone && (
                <a href={`tel:${b.customerPhone}`} className="block underline">
                  {formatMobile(b.customerPhone)}
                </a>
              )}
              {b.customerEmail && (
                <a href={`mailto:${b.customerEmail}`} className="block underline">
                  {b.customerEmail}
                </a>
              )}
            </dd>
          </>
        )}
        {b.message && (
          <>
            <dt className="text-foreground/65">Beskjed</dt>
            <dd className="whitespace-pre-line">{b.message}</dd>
          </>
        )}
        {form && (
          <>
            <dt className="text-foreground/65">Egenerklæring</dt>
            <dd>{form === "sendt" ? "Sendt, se journalen" : b.customerUserId ? "Ikke sendt ennå" : `Ikke sendt (timen har ingen kundekonto, fylles ut ${w.atPlace})`}</dd>
          </>
        )}
        <dt className="text-foreground/65">Bestilt</dt>
        <dd>{b.source === "admin" ? `I admin av ${b.createdBy}` : "På nett"}</dd>
      </dl>

      <div className="flex flex-wrap gap-2">
        {b.status !== "cancelled" &&
          b.status !== "held" &&
          about.map((p) => (
            <Link key={p.id} href={`${p.path}/${b.id}`} className="inline-flex h-9 items-center rounded-full border px-4 text-sm hover:bg-secondary">
              {p.label}
            </Link>
          ))}
        {past && (b.status === "confirmed" || b.status === "no_show") && <StatusButton id={b.id} status="completed" label="Møtt" />}
        {past && (b.status === "confirmed" || b.status === "completed") && <StatusButton id={b.id} status="no_show" label="Ikke møtt" />}
        {open && (
          <CancelBooking
            id={b.id}
            label={b.payment === "online" && b.status === "confirmed" ? "Avbestill og refunder" : "Avbestill timen"}
            // Who cancelled matters only when a fee could follow: a fee is set and the deadline has passed
            askWho={b.status === "confirmed" && rules.noShowFeeOre > 0 && b.startsAt.getTime() - new Date().getTime() < rules.cancelHours * 3600_000}
          />
        )}
      </div>

      {(feeReason(b, rules.cancelHours) || b.feeOre > 0) && b.customerEmail && (rules.noShowFeeOre > 0 || b.feeOre > 0) && (
        <section aria-labelledby="gebyr" className="glass-kort rounded-[22px] p-5">
          <h2 id="gebyr" className="mb-2 font-serif text-2xl">
            Gebyr
          </h2>
          {b.feePaidAt ? (
            <p className="text-sm">Gebyret på {formatPrice(b.feeOre / 100)} er betalt.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-foreground/70">
                {b.feeOre > 0
                  ? `Gebyret på ${formatPrice(b.feeOre / 100)} er satt og ikke betalt ennå. Kunden betaler med lenken under, som også står i e-posten.`
                  : `Send kunden en betalingslenke på ${formatPrice(rules.noShowFeeOre / 100)} for ${feeReason(b, rules.cancelHours) === "no_show" ? "ikke møtt" : "sen avbestilling"}.`}
              </p>
              {b.feeOre > 0 && (
                <label className="mb-3 block text-sm">
                  <span className="mb-1 block font-medium">Betalingslenke (kan også sendes på SMS eller i en melding)</span>
                  <input readOnly value={`${origin}/bestill/gebyr?id=${b.publicId}`} className={`${inputClass} font-mono text-xs`} />
                </label>
              )}
              <ActionForm action={sendFee} submit={b.feeOre > 0 ? "Send på nytt" : "Send gebyr"}>
                <input type="hidden" name="id" value={b.id} />
              </ActionForm>
            </>
          )}
        </section>
      )}

      {open && (
        <section aria-labelledby="flytt" className="glass-kort rounded-[22px] p-5">
          <h2 id="flytt" className="mb-3 font-serif text-2xl">
            Flytt timen
          </h2>
          <ActionForm action={moveAdminBooking} submit="Flytt" className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="id" value={b.id} />
            <label className="text-sm">
              <span className="mb-1 block font-medium">Dato</span>
              <input type="date" name="date" required defaultValue={start.date} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Klokken</span>
              <input name="time" required defaultValue={formatMinutes(start.minutes)} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">{w.Staff}</span>
              <select name="staffId" defaultValue={b.staffId} className={inputClass}>
                {staff
                  .filter((s) => s.active || s.id === b.staffId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
          </ActionForm>
          <p className="mt-3 text-xs text-foreground/60">Timen kan bare flyttes til en tid {w.theStaff} og {w.resources} er ledige.</p>
        </section>
      )}
    </div>
  );
}
