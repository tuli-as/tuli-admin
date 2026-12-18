"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Ban, Loader2, PackageCheck, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OrderStatus } from "@/db/schema";
import { cancelOrder, deleteOrder, markNotShipped, markShipped, saveOrderNote } from "../actions";

interface Props {
  id: number;
  status: OrderStatus;
  paid: boolean;
  pickup: boolean;
  trackingNumber: string;
  note: string;
}

function Submit({ children, variant }: { children: React.ReactNode; variant?: "outline" | "green" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending} className="rounded-full">
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </Button>
  );
}

export default function OrderActions({ id, status, paid, pickup, trackingNumber, note }: Props) {
  const [cancelState, cancelAction, cancelling] = useActionState(cancelOrder, {});
  const [shipState, shipAction] = useActionState(markShipped, {});
  const cancelFormId = `kanseller-${id}`;
  return (
    <section className="glass-kort rounded-[22px] p-5" aria-label="Behandle ordren">
      {status === "paid" && (
        <form action={shipAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="id" value={id} />
          {!pickup && (
            <label className="flex-1 text-sm">
              <span className="mb-1.5 block font-medium">Sporingsnummer (valgfritt)</span>
              <input
                name="trackingNumber"
                defaultValue={trackingNumber}
                autoComplete="off"
                className="h-10 w-full rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          )}
          {pickup && <p className="flex-1 text-sm text-foreground/75">Kunden henter selv. Trykk når bestillingen er klar, så får kunden beskjed på e-post.</p>}
          <Submit variant="green">
            <PackageCheck className="h-4 w-4" /> {pickup ? "Klar til henting" : "Marker som sendt"}
          </Submit>
        </form>
      )}
      {shipState.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {shipState.error}
        </p>
      )}

      {status === "shipped" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-foreground/75">
            {pickup ? "Kunden har fått beskjed om at bestillingen er klar til henting." : trackingNumber ? `Sendt med sporingsnummer ${trackingNumber}.` : "Ordren er sendt."}
          </p>
          <form action={markNotShipped}>
            <input type="hidden" name="id" value={id} />
            <Submit variant="outline">
              <RotateCcw className="h-4 w-4" /> Angre
            </Submit>
          </form>
        </div>
      )}

      {status === "pending" && (
        <p className="text-sm text-foreground/75">
          Kunden har gått til betaling, men ikke fullført. Ordren blir avbrutt automatisk hvis betalingen ikke gjennomføres.
        </p>
      )}
      {status === "cancelled" && (
        <p className="text-sm text-foreground/75">
          {paid
            ? "Ordren er kansellert og refundert, og varene er lagt tilbake på lager."
            : "Betalingen ble aldri fullført. Ingen penger er trukket."}
        </p>
      )}

      <form action={saveOrderNote} className="mt-5 border-t pt-4">
        <input type="hidden" name="id" value={id} />
        <label className="text-sm">
          <span className="mb-1.5 block font-medium">Intern notat</span>
          <textarea
            name="note"
            defaultValue={note}
            rows={2}
            placeholder="Bare synlig for dere"
            className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <Submit variant="outline">Lagre notat</Submit>

          {(status === "paid" || status === "shipped") && (
            <button
              type="submit"
              form={cancelFormId}
              disabled={cancelling}
              onClick={(e) => {
                if (
                  !confirm(
                    "Kansellere ordren? Det kunden betalte, betales tilbake automatisk i Stripe, varene legges tilbake på lager og kunden får e-post."
                  )
                )
                  e.preventDefault();
              }}
              className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4 disabled:opacity-60"
            >
              {cancelling ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Ban className="h-4 w-4" aria-hidden />} Kanseller og
              refunder
            </button>
          )}
          {!paid && (
            <button
              type="submit"
              formAction={deleteOrder}
              onClick={(e) => {
                if (!confirm("Slette denne uferdige ordren?")) e.preventDefault();
              }}
              className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Slett
            </button>
          )}
        </div>
      </form>
      {/* Its own form so the refund can report an error; the button above submits it */}
      <form id={cancelFormId} action={cancelAction} hidden>
        <input type="hidden" name="id" value={id} />
      </form>
      {cancelState.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {cancelState.error}
        </p>
      )}
    </section>
  );
}
