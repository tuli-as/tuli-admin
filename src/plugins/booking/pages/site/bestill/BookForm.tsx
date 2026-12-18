"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { formatMobile } from "@/lib/phone";
import { CreditCard, Loader2, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bookTime, type BookState } from "./actions";
import type { Words } from "@/lib/tenant/words";

const inputClass = "h-11 w-full rounded-xl border bg-background px-3 text-base focus:outline-none focus:ring-2 focus:ring-ring";

interface Props {
  serviceId: number;
  staffId: number | null;
  start: string;
  phone: string;
  /** What the service allows, given that online payment is available */
  payment: "online" | "clinic" | "choice";
  /** How the business takes payment online */
  methods: { card: boolean; vipps: boolean };
  giftCards: boolean;
  price: string;
  /** Where the confirmation goes */
  email: string;
  /** The industry's words (src/lib/tenant/words.ts) */
  words: Pick<Words, "place" | "atPlace" | "health">;
}

export default function BookForm({ serviceId, staffId, start, phone, payment, methods, giftCards, price, email, words: w }: Props) {
  const [state, action, pending] = useActionState<BookState, FormData>(bookTime, {});
  const [choice, setChoice] = useState<"online" | "clinic">(payment === "clinic" ? "clinic" : "online");
  const [method, setMethod] = useState<"card" | "vipps">(methods.card ? "card" : "vipps");
  const online = payment === "online" || (payment === "choice" && choice === "online");
  const how = methods.card && methods.vipps ? "med kort eller Vipps" : methods.vipps ? "med Vipps" : "med kort";
  return (
    <form
      action={action}
      // Sent by hand, so a wrong number stays in the field to be put right (simulering 2026-12-01: the field was
      // emptied back to the saved number, and the second tap sent that one instead)
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="serviceId" value={serviceId} />
      {staffId && <input type="hidden" name="staffId" value={staffId} />}
      <input type="hidden" name="start" value={start} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Mobilnummer</span>
        <span className="flex items-stretch overflow-hidden rounded-xl border bg-background focus-within:ring-2 focus-within:ring-ring">
          <span className="grid place-items-center border-r bg-secondary/50 px-3 text-foreground/60" aria-hidden>
            +47
          </span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            required
            // The saved number without +47, which stands in front of the field («+4740000000» was shown)
            defaultValue={phone ? formatMobile(phone) : ""}
            placeholder="400 00 000"
            className="h-11 w-full min-w-0 bg-transparent px-3 text-base focus:outline-none"
          />
        </span>
        <span className="mt-1 block text-foreground/60">Så {w.place} kan nå deg hvis noe endrer seg.</span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Beskjed til {w.place} (valgfritt)</span>
        <textarea name="message" rows={3} maxLength={500} className={`${inputClass} h-auto py-2`} />
        {w.health && <span className="mt-1 block text-foreground/60">Ikke skriv helseopplysninger her. Det tar vi {w.atPlace}.</span>}
      </label>
      {payment === "choice" ? (
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-medium">Betaling</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["online", "Betal nå", `${price} ${how}`],
                ["clinic", `Betal ${w.atPlace}`, "Når du kommer"],
              ] as const
            ).map(([value, label, hint]) => (
              <label key={value} className="flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 has-[:checked]:border-foreground">
                <input type="radio" name="payment" value={value} checked={choice === value} onChange={() => setChoice(value)} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="block text-foreground/60">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <input type="hidden" name="payment" value={payment} />
          <p className="flex items-center gap-3 rounded-xl bg-secondary/60 px-4 py-3 text-sm">
            {payment === "online" ? <CreditCard className="h-4 w-4 shrink-0 text-foreground/60" aria-hidden /> : <Store className="h-4 w-4 shrink-0 text-foreground/60" aria-hidden />}
            {payment === "online" ? `Timen betales når du bestiller (${price}).` : `Du betaler ${w.atPlace} når du kommer (${price}).`}
          </p>
        </>
      )}
      {online && methods.card && methods.vipps ? (
        <fieldset className="text-sm">
          <legend className="mb-1.5 font-medium">Betal med</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["card", "Kort"],
                ["vipps", "Vipps"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 has-[:checked]:border-foreground">
                <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} className="h-4 w-4" />
                <span className="font-medium">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="method" value={method} />
      )}
      {online && giftCards && (
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Gavekort (valgfritt)</span>
          <input name="giftCard" autoComplete="off" placeholder="Koden på gavekortet" className={`${inputClass} uppercase`} />
          <span className="mt-1 block text-foreground/60">Gavekortet trekkes først. Resten betaler du med {method === "vipps" ? "Vipps" : "kort"}.</span>
        </label>
      )}
      {online && (
        <p className="text-sm text-foreground/65">
          {method === "vipps"
            ? "Tiden holdes av mens du godkjenner i Vipps. Beløpet reserveres nå og trekkes etter timen. Avbestiller du innen fristen, frigis reservasjonen."
            : "Tiden holdes av mens du betaler. Avbestiller du innen fristen, får du pengene tilbake."}
        </p>
      )}
      {state.error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full rounded-full">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {online ? "Gå til betaling" : "Bestill timen"}
      </Button>
      <p className="text-center text-xs text-foreground/55">Bekreftelsen sendes til {email}.</p>
    </form>
  );
}
