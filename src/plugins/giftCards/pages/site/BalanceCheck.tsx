"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/utils";
import { checkBalance } from "./actions";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric" });

/** placeholder: the business's own code format, e.g. «LINDE-XXXX-XXXX» */
export default function BalanceCheck({ placeholder }: { placeholder: string }) {
  const [state, action, pending] = useActionState(checkBalance, {});

  return (
    <form action={action} className="rounded-2xl border bg-card p-5 shadow-sm md:p-6">
      <label htmlFor="code" className="font-serif text-2xl">Sjekk saldo</label>
      <p className="mt-1 text-sm text-foreground/70">Skriv inn koden på gavekortet ditt.</p>
      <div className="mt-4 flex gap-2">
        <input
          id="code"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          placeholder={placeholder}
          className="h-11 min-w-0 flex-1 rounded-full border bg-background px-4 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <Button type="submit" variant="outline" disabled={pending} className="h-11 rounded-full px-5">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sjekk"}
        </Button>
      </div>
      <div aria-live="polite">
        {state.error && <p className="mt-3 text-sm text-[#7A4A42]">{state.error}</p>}
        {state.code && state.balanceOre != null && (
          <p className="mt-3 text-sm">
            <span className="font-medium">{formatPrice(state.balanceOre / 100)}</span> igjen av{" "}
            {formatPrice((state.amountOre ?? 0) / 100)}
            {state.expiresAt && ` · gyldig til ${dateFormat.format(new Date(state.expiresAt))}`}
          </p>
        )}
      </div>
    </form>
  );
}
