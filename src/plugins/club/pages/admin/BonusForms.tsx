"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bonusEarnedFor, earnRateLabel, type BonusSettings } from "../../shared/bonus-rules";
import { adjustBonusAction, saveBonusRules } from "./actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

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

function Suffix({ children, unit }: { children: React.ReactNode; unit: string }) {
  return (
    <div className="relative">
      {children}
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-foreground/50">{unit}</span>
    </div>
  );
}

const kr = (n: number) => `${new Intl.NumberFormat("nb-NO").format(n)} kr`;

export function BonusRulesForm({ initial }: { initial: BonusSettings }) {
  const [state, action, pending] = useActionState(saveBonusRules, {});
  const [perThousand, setPerThousand] = useState(String(initial.perThousandKr));
  const [campaign, setCampaign] = useState(initial.campaign !== null);
  const preview: BonusSettings = { ...initial, enabled: true, perThousandKr: Number(perThousand.replace(",", ".")) || 0, campaign: null };

  return (
    <form action={action} className="space-y-5">
      <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-secondary/60 p-4">
        <input type="checkbox" name="enabled" defaultChecked={initial.enabled} className="mt-1 h-4 w-4" />
        <span>
          <span className="block font-medium">Bonus er på</span>
          <span className="block text-sm text-foreground/70">
            Medlemmer tjener og kan bruke bonus i nettbutikken. Slår du den av, beholder medlemmene saldoen, men kan ikke tjene eller bruke
            den før den er på igjen.
          </span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Bonus per 1000 kr"
          htmlFor="perThousandKr"
          hint={
            preview.perThousandKr > 0
              ? `${earnRateLabel(preview)}. Et kjøp for 649 kr gir ${kr(bonusEarnedFor(64900, preview) / 100)}.`
              : "Regnes for hver krone, av varene etter rabatt."
          }
        >
          <Suffix unit="kr">
            <input
              id="perThousandKr"
              name="perThousandKr"
              inputMode="decimal"
              value={perThousand}
              onChange={(e) => setPerThousand(e.target.value)}
              required
              className={inputClass}
            />
          </Suffix>
        </Field>
        <Field label="Kan brukes fra" htmlFor="minUseKr" hint="Saldoen kunden må ha før bonusen kan brukes. 0 = med en gang.">
          <Suffix unit="kr">
            <input id="minUseKr" name="minUseKr" inputMode="numeric" defaultValue={initial.minUseKr} required className={inputClass} />
          </Suffix>
        </Field>
        <Field label="Maks andel av varene" htmlFor="maxSharePercent" hint="Hvor mye av en ordre som kan betales med bonus. 100 = alt.">
          <Suffix unit="%">
            <input id="maxSharePercent" name="maxSharePercent" inputMode="numeric" defaultValue={initial.maxSharePercent} required className={inputClass} />
          </Suffix>
        </Field>
        <Field label="Utløper etter" htmlFor="expiryMonths" hint="Måneder uten kjøp før ubrukt bonus utløper. 0 = aldri.">
          <Suffix unit="mnd">
            <input id="expiryMonths" name="expiryMonths" inputMode="numeric" defaultValue={initial.expiryMonths} required className={inputClass} />
          </Suffix>
        </Field>
      </div>

      <div className="rounded-xl border p-4">
        <label className="flex cursor-pointer items-center gap-3">
          <input type="checkbox" name="campaign" checked={campaign} onChange={(e) => setCampaign(e.target.checked)} className="h-4 w-4" />
          <span className="font-medium">Kampanje med ekstra bonus</span>
        </label>
        {campaign && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="Ganger vanlig bonus" htmlFor="multiplier" hint="2 = dobbel bonus">
              <input id="multiplier" name="multiplier" inputMode="decimal" defaultValue={initial.campaign?.multiplier ?? 2} className={inputClass} />
            </Field>
            <Field label="Fra og med" htmlFor="from">
              <input id="from" name="from" type="date" defaultValue={initial.campaign?.from ?? ""} className={inputClass} />
            </Field>
            <Field label="Til og med" htmlFor="to">
              <input id="to" name="to" type="date" defaultValue={initial.campaign?.to ?? ""} className={inputClass} />
            </Field>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre
        </Button>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
        {state.saved && !pending && <p className="text-sm text-foreground/70">Lagret.</p>}
      </div>
    </form>
  );
}

export function AdjustBonusForm() {
  const [state, action, pending] = useActionState(adjustBonusAction, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Kundens e-post" htmlFor="adjust-email">
        <input id="adjust-email" name="email" type="email" required className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field label="Beløp" htmlFor="adjust-amount" hint="Minus for å trekke">
          <Suffix unit="kr">
            <input id="adjust-amount" name="amount" inputMode="decimal" placeholder="100" required className={inputClass} />
          </Suffix>
        </Field>
        <Field label="Begrunnelse" htmlFor="adjust-note" hint="Kunden ser denne på Min konto">
          <input id="adjust-note" name="note" placeholder="Kjøp i klinikken 12. okt." required maxLength={200} className={inputClass} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending} className="h-11 rounded-full px-6">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Registrer
        </Button>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
        {state.saved && !pending && <p className="text-sm text-foreground/70">Registrert.</p>}
      </div>
    </form>
  );
}
