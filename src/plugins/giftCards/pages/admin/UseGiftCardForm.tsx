"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/utils";
import { registerClinicUse } from "./actions";

export default function UseGiftCardForm({ id, balanceOre, atPlace = "i klinikken" }: { id: number; balanceOre: number; atPlace?: string }) {
  const [state, action, pending] = useActionState(registerClinicUse, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.message) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="mt-5 border-t pt-4">
      <input type="hidden" name="id" value={id} />
      <p className="font-medium">Brukt {atPlace}</p>
      <p className="mt-0.5 text-sm text-foreground/70">Trekk beløpet kunden bruker på en behandling eller et kjøp.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative sm:w-36">
          <input
            name="amount"
            inputMode="decimal"
            required
            aria-label="Beløp i kroner"
            placeholder={String(balanceOre / 100)}
            className="h-10 w-full rounded-full border bg-background pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-foreground/60">kr</span>
        </div>
        <input
          name="note"
          maxLength={200}
          aria-label="Hva gjaldt det (valgfritt)"
          placeholder="Hva gjaldt det? (valgfritt)"
          className="h-10 min-w-0 flex-1 rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <Button
          type="submit"
          disabled={pending}
          className="rounded-full"
          onClick={(e) => {
            const amount = (form.current?.elements.namedItem("amount") as HTMLInputElement | null)?.value;
            if (amount && !confirm(`Trekke ${amount} kr fra gavekortet? Saldo nå: ${formatPrice(balanceOre / 100)}.`)) e.preventDefault();
          }}
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Trekk beløp
        </Button>
      </div>
      {state.error && <p role="alert" className="mt-2 text-sm text-danger">{state.error}</p>}
      {state.message && <p role="status" className="mt-2 text-sm text-ok">{state.message}</p>}
    </form>
  );
}
