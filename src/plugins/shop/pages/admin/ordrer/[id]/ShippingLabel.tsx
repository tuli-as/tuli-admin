"use client";

import type { Parcel } from "../../../../shared/parcel";

import { useActionState } from "react";
import { ExternalLink, Loader2, Printer, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createShippingLabel, removeShippingLabel } from "../actions";

interface Props {
  id: number;
  configured: boolean;
  shipmentId: string;
  /** The label PDF at the carrier (from Profrakt) */
  labelUrl: string;
  trackingNumber: string;
  trackingHref: string | null;
  /** The parcel worked out from the products (src/plugins/shop/shared/parcel.ts) */
  parcel: Parcel;
  /** The shipping products to choose from (shipping.labelProducts), the first chosen to begin with; none = the one set up */
  products?: { agreement: number; product: string; label: string; hint?: string }[];
  /** Profrakt's test environment (PROFRAKT_STAGE): only then the box for a label without the customer's e-mail and phone */
  stage?: boolean;
}

/** Shipping label from Profrakt for orders that are sent */
export default function ShippingLabel({ id, configured, shipmentId, labelUrl, trackingNumber, trackingHref, parcel, products = [], stage = false }: Props) {
  const [state, action, pending] = useActionState(createShippingLabel, {});

  return (
    <section className="glass-kort rounded-[22px] p-5" aria-labelledby="fraktetikett">
      <h2 id="fraktetikett" className="flex items-center gap-2 font-medium">
        <Tag className="h-4 w-4 text-primary" aria-hidden /> Fraktetikett
      </h2>

      {!configured ? (
        <p className="mt-2 text-sm text-foreground/70">Fraktetiketter er ikke satt opp ennå. Tuli setter dem opp for dere.</p>
      ) : shipmentId ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {labelUrl && (
            <Button asChild className="rounded-full">
              <a href={labelUrl} target="_blank" rel="noopener noreferrer">
                <Printer className="h-4 w-4" /> Skriv ut etikett
              </a>
            </Button>
          )}
          {trackingNumber && (
            <span className="text-sm text-foreground/75">
              Sporing:{" "}
              {trackingHref ? (
                <a href={trackingHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                  {trackingNumber} <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              ) : (
                trackingNumber
              )}
            </span>
          )}
          <form
            action={removeShippingLabel}
            onSubmit={(e) => {
              if (!confirm("Fjerne etiketten fra ordren? Bruk den ikke på en pakke etterpå. En etikett som ikke leveres inn, koster ingenting.")) e.preventDefault();
            }}
            className="ml-auto"
          >
            <input type="hidden" name="id" value={id} />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 text-sm text-foreground/60 underline-offset-2 hover:text-danger hover:underline"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Fjern etikett
            </button>
          </form>
        </div>
      ) : (
        <form action={action} className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <input type="hidden" name="id" value={id} />
          {/* A few choices side by side, the first chosen to begin with (Ryan 2026-11-27: easier than a list) */}
          {products.length > 1 && (
            <fieldset className="text-sm sm:basis-full">
              <legend className="mb-1.5 font-medium">Fraktprodukt</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {products.map((p, i) => (
                  <label
                    key={`${p.agreement}:${p.product}`}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-background px-4 py-3 transition-colors hover:bg-secondary has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                  >
                    <input type="radio" name="product" value={`${p.agreement}:${p.product}`} defaultChecked={i === 0} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]" />
                    <span className="min-w-0">
                      <span className="block font-medium">{p.label}</span>
                      {p.hint && <span className="block text-xs text-foreground/65">{p.hint}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="text-sm">
            <span className="mb-1.5 block font-medium">Vekt på pakken</span>
            <span className="relative block sm:w-36">
              <input
                name="weight"
                type="number"
                inputMode="numeric"
                min={1}
                max={35000}
                defaultValue={parcel.weightGrams}
                required
                className="h-10 w-full rounded-full border bg-background pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-foreground/60">g</span>
            </span>
            <span className={cn("mt-1.5 block text-xs", parcel.missing ? "text-warn" : "text-foreground/60")}>
              {parcel.missing === parcel.units
                ? "Varene har ingen vekt lagt inn, så standardvekten er brukt. Legg inn vekt på varene for riktig frakt."
                : parcel.missing
                  ? `Regnet ut fra varene. ${parcel.missing} ${parcel.missing === 1 ? "vare mangler" : "varer mangler"} vekt, så det er lagt til litt for ${parcel.missing === 1 ? "den" : "dem"}.`
                  : `Regnet ut fra vekten på ${parcel.units === 1 ? "varen" : `de ${parcel.units} varene`}.`}
            </span>
          </label>
          <Button type="submit" disabled={pending} className="rounded-full">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Tag className="h-4 w-4" />}
            Lag fraktetikett
          </Button>
          {/* A real label either way: without the customer's e-mail and phone the carrier tells them nothing,
              so only in Profrakt's test environment (Ryan 2026-11-27) */}
          {stage && (
            <label className="flex items-center gap-2 pb-2.5 text-sm text-foreground/70">
              <input type="checkbox" name="test" className="h-4 w-4 accent-primary" />
              Test – ikke varsle kunden
            </label>
          )}
        </form>
      )}
      {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
    </section>
  );
}
