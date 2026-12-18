"use client";

import { useState } from "react";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import { saveShippingPrice } from "./actions";

/** The shipping price, free shipping over an amount, and collecting it oneself (Admin → Frakt) */
export default function ShippingPriceForm({ cost, freeThreshold, pickup, pickupLabel }: { cost: number; freeThreshold: number | null; pickup: boolean; pickupLabel: string }) {
  const [collect, setCollect] = useState(pickup);
  return (
    <ActionForm action={saveShippingPrice} submit="Lagre frakten" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Fraktpris (kr)</span>
          <input name="cost" inputMode="numeric" required defaultValue={String(cost)} className={inputClass} />
          <span className="mt-1 block text-xs text-foreground/60">Det kunden betaler for å få varene sendt. 0 er gratis frakt.</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Gratis frakt over (kr)</span>
          <input name="freeThreshold" inputMode="numeric" defaultValue={freeThreshold == null ? "" : String(freeThreshold)} placeholder="Tomt = aldri" className={inputClass} />
          <span className="mt-1 block text-xs text-foreground/60">Handlekurven viser hvor mye som mangler.</span>
        </label>
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" name="pickup" value="på" checked={collect} onChange={(e) => setCollect(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
        <span>
          Kundene kan hente selv, gratis
          <span className="block text-foreground/65">De velger det i handlekurven, og oppgir ingen adresse.</span>
        </span>
      </label>
      {collect && (
        <label className="block max-w-sm">
          <span className="mb-1.5 block text-sm font-medium">Hva hentingen heter</span>
          <input name="pickupLabel" required maxLength={60} defaultValue={pickupLabel} placeholder="Hent i butikken" className={inputClass} />
        </label>
      )}
    </ActionForm>
  );
}
