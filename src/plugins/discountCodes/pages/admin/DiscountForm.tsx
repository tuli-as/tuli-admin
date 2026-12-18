"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveDiscount } from "./actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

export interface DiscountFormValues {
  code: string;
  description: string;
  type: "percent" | "amount";
  value: string;
  firstOrderOnly: boolean;
  membersOnly: boolean;
  minSubtotal: string;
  maxRedemptions: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function DiscountForm({ initial, editing }: { initial: DiscountFormValues; editing: boolean }) {
  const [state, action, pending] = useActionState(saveDiscount, {});
  const [type, setType] = useState(initial.type);

  return (
    <form action={action} className="space-y-5">
      {editing && <input type="hidden" name="existing" value={initial.code} />}
      <section className="glass-kort rounded-[22px] space-y-4 p-5 md:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode" htmlFor="code" hint={editing ? "Koden kan ikke endres." : "Det kunden skriver, f.eks. HOST20."}>
            <input
              id="code"
              name="code"
              required
              maxLength={40}
              defaultValue={initial.code}
              readOnly={editing}
              autoCapitalize="characters"
              className={`${inputClass} uppercase read-only:text-foreground/60`}
            />
          </Field>
          <Field label="Rabatt" htmlFor="value">
            <div className="flex gap-2">
              <input id="value" name="value" required inputMode="decimal" defaultValue={initial.value} className={inputClass} />
              <select
                name="type"
                value={type}
                onChange={(e) => setType(e.target.value as "percent" | "amount")}
                aria-label="Type rabatt"
                className="h-11 rounded-xl border bg-background px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="percent">%</option>
                <option value="amount">kr</option>
              </select>
            </div>
          </Field>
        </div>
        <Field label="Beskrivelse (valgfritt)" htmlFor="description" hint="Bare for dere, f.eks. «Høstkampanje Instagram».">
          <input id="description" name="description" maxLength={200} defaultValue={initial.description} className={inputClass} />
        </Field>
        <p className="text-xs text-muted-foreground">Rabatten gjelder varene, ikke frakten.</p>
      </section>

      <section className="glass-kort rounded-[22px] space-y-4 p-5 md:p-6">
        <h2 className="font-medium">Regler</h2>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="membersOnly" defaultChecked={initial.membersOnly} className="mt-0.5 h-4 w-4 accent-primary" />
          <span>
            Bare for medlemmer i kundeklubben
            <span className="block text-foreground/60">Kunden må være logget inn.</span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="firstOrderOnly" defaultChecked={initial.firstOrderOnly} className="mt-0.5 h-4 w-4 accent-primary" />
          <span>
            Bare første bestilling
            <span className="block text-foreground/60">Kunden må være logget inn, så vi kan se at de ikke har handlet før.</span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Minstebeløp for varene (kr)" htmlFor="minSubtotal" hint="Tom = ingen grense.">
            <input id="minSubtotal" name="minSubtotal" inputMode="numeric" defaultValue={initial.minSubtotal} className={inputClass} />
          </Field>
          <Field label="Kan brukes totalt (antall ordrer)" htmlFor="maxRedemptions" hint="Tom = ingen grense.">
            <input id="maxRedemptions" name="maxRedemptions" inputMode="numeric" defaultValue={initial.maxRedemptions} className={inputClass} />
          </Field>
          <Field label="Gjelder fra" htmlFor="startsAt" hint="Tom = med en gang.">
            <input id="startsAt" name="startsAt" type="date" defaultValue={initial.startsAt} className={inputClass} />
          </Field>
          <Field label="Gjelder til og med" htmlFor="endsAt" hint="Tom = ingen sluttdato.">
            <input id="endsAt" name="endsAt" type="date" defaultValue={initial.endsAt} className={inputClass} />
          </Field>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="active" defaultChecked={initial.active} className="h-4 w-4 accent-primary" />
          Aktiv (kan brukes)
        </label>
      </section>

      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre rabattkode
      </Button>
    </form>
  );
}
