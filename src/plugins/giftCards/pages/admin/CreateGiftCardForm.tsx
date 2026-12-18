"use client";

import { useActionState, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClinicGiftCard } from "./actions";

const inputClass =
  "h-10 w-full rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

/** For gift cards sold in the clinic: creates an active card with a code to print */
/** `atPlace`: «i klinikken», «i salongen», «hos oss» (src/lib/tenant/words.ts) */
export default function CreateGiftCardForm({ atPlace = "i klinikken" }: { atPlace?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createClinicGiftCard, {});

  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className="rounded-full">
        <Plus className="h-4 w-4" /> Lag gavekort solgt {atPlace}
      </Button>
    );
  }

  return (
    <form action={action} className="glass-kort rounded-[22px] p-5">
      <p className="font-medium">Nytt gavekort</p>
      <p className="mt-1 text-sm text-foreground/70">
        For gavekort som er betalt {atPlace}. Du får en kode og et gavekort som kan skrives ut.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[9rem_1fr]">
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Beløp (kr)</span>
          <input name="amount" inputMode="decimal" required placeholder="1000" className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Til (valgfritt)</span>
          <input name="recipient" maxLength={60} className={inputClass} />
        </label>
      </div>
      <label className="mt-3 block text-sm">
        <span className="mb-1.5 block font-medium">Hilsen på gavekortet (valgfritt)</span>
        <input name="message" maxLength={200} className={inputClass} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="mb-1.5 block font-medium">Intern notat (valgfritt)</span>
        <input name="note" maxLength={500} placeholder={`F.eks. betalt med kort ${atPlace}`} className={inputClass} />
      </label>
      {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
      <div className="mt-4 flex gap-2">
        <Button type="submit" disabled={pending} className="rounded-full">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Lag gavekort
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="rounded-full">
          Avbryt
        </Button>
      </div>
    </form>
  );
}
