"use client";

import { Ban } from "lucide-react";
import { cancelGiftCard } from "./actions";

export default function CancelGiftCardButton({ id }: { id: number }) {
  return (
    <form
      action={cancelGiftCard}
      onSubmit={(e) => {
        if (!confirm("Kansellere gavekortet? Koden slutter å virke. Er det kjøpt på nett, må pengene refunderes i Stripe.")) {
          e.preventDefault();
        }
      }}
      className="text-center"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
        <Ban className="h-4 w-4" aria-hidden /> Kanseller gavekort
      </button>
    </form>
  );
}
