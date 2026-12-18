"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ShopLook } from "@/lib/tenant/types";
import { saveShopLookAction } from "../actions";

const input = "h-10 w-full rounded-xl border bg-background px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const area = "w-full rounded-xl border bg-background px-3 py-2 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="mt-0.5 block text-sm text-foreground/65">{hint}</span>
      </span>
    </label>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-foreground/60">{hint}</span>}
    </label>
  );
}

/** The shop's look (ShopLook): what is on, and the short texts; saved at once (saveShopLook) */
export default function ShopLookForm({ initial, compact = false, onSaved }: { initial: ShopLook; /** In the builder's panel: narrower, smaller headings */ compact?: boolean; /** After a save, such as redrawing the preview */ onSaved?: () => void }) {
  const [look, setLook] = useState<ShopLook>(initial);
  const [details, setDetails] = useState(initial.details?.length ? initial.details : [{ label: "", value: "" }]);
  const [ownPromises, setOwnPromises] = useState(initial.promises !== undefined);
  const [promises, setPromises] = useState((initial.promises ?? []).join("\n"));
  const [crumb, setCrumb] = useState({ label: initial.crumb?.label ?? "", href: initial.crumb?.href ?? "" });
  const [pending, start] = useTransition();
  const set = (patch: Partial<ShopLook>) => setLook((l) => ({ ...l, ...patch }));
  const save = () =>
    start(async () => {
      const error = await saveShopLookAction({
        ...look,
        crumb: crumb.label.trim() && crumb.href ? crumb : undefined,
        details: details.filter((d) => d.label.trim() && d.value.trim()),
        promises: ownPromises ? promises.split("\n").map((p) => p.trim()).filter(Boolean) : undefined,
      });
      if (error) return void toast.error(error);
      toast.success("Lagret. Endringene vises i nettbutikken med en gang.");
      onSaved?.();
    });
  return (
    <div className={compact ? "space-y-6 [&_h2]:text-base [&_label.rounded-xl]:p-3" : "space-y-8"}>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Produktene</h2>
        <Toggle checked={Boolean(look.colours)} onChange={(v) => set({ colours: v || undefined })} label="Farge bak hvert produkt" hint="Fargen, klistremerket og undertittelen fra hvert produkt (Produkter → Utseende i nettbutikken)." />
        <Toggle checked={Boolean(look.buyOnCard)} onChange={(v) => set({ buyOnCard: v || undefined })} label="Kjøp rett fra kortet" hint="Størrelsene med pris og «Legg i handlekurv» på hvert produkt i butikken." />
        <Toggle checked={Boolean(look.next)} onChange={(v) => set({ next: v || undefined })} label="«Neste» nederst på produktet" hint="Det neste produktet i butikken, i sin farge, i stedet for lignende produkter." />
        {look.next && (
          <Field label="Teksten over neste produkt" hint="Tom = «Neste».">
            <input value={look.nextLabel ?? ""} onChange={(e) => set({ nextLabel: e.target.value || undefined })} maxLength={40} placeholder="Neste" className={input} />
          </Field>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Butikksiden</h2>
        <Toggle checked={Boolean(look.noFilters)} onChange={(v) => set({ noFilters: v || undefined })} label="Uten søk og filtre" hint="Bare produktene, i rekkefølgen dere har valgt. Passer når dere har få produkter." />
        <Field label="Liten tekst over overskriften" hint="Tom = «navnet nettbutikk».">
          <input value={look.eyebrow ?? ""} onChange={(e) => set({ eyebrow: e.target.value || undefined })} maxLength={60} placeholder="Produkter" className={input} />
        </Field>
        <Field label="Overskrift" hint="Tom = «Nettbutikk».">
          <input value={look.title ?? ""} onChange={(e) => set({ title: e.target.value || undefined })} maxLength={80} placeholder="Nettbutikk" className={input} />
        </Field>
        <Field label="Tekst under overskriften" hint="For eksempel hvordan varene sendes.">
          <input value={look.intro ?? ""} onChange={(e) => set({ intro: e.target.value || undefined })} maxLength={300} className={input} />
        </Field>
        <Field label="Liten skrift" hint="Under produktene og på hvert produkt, for eksempel en advarsel.">
          <input value={look.fine ?? ""} onChange={(e) => set({ fine: e.target.value || undefined })} maxLength={300} className={input} />
        </Field>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">På hvert produkt</h2>
        <div>
          <span className="block text-sm font-medium">Veien tilbake</span>
          <p className="mb-2 text-xs text-foreground/60">Står over navnet på produktet, for eksempel «Sortene» og «/#sortene». Tom = «Nettbutikk» og gruppen over bildet.</p>
          <div className="grid grid-cols-2 gap-2">
            <input value={crumb.label} onChange={(e) => setCrumb((c) => ({ ...c, label: e.target.value }))} maxLength={40} placeholder="Teksten" aria-label="Teksten på veien tilbake" className={input} />
            <input value={crumb.href} onChange={(e) => setCrumb((c) => ({ ...c, href: e.target.value.trim() }))} maxLength={200} placeholder="/produkter" aria-label="Siden veien tilbake går til" className={input} />
          </div>
        </div>
        <Field label="Felles tekst" hint="Vises på produkter som ikke har en egen beskrivelse.">
          <textarea value={look.productText ?? ""} onChange={(e) => set({ productText: e.target.value || undefined })} rows={3} maxLength={1500} className={area} />
        </Field>
        <div>
          <span className="block text-sm font-medium">Faste opplysninger</span>
          <p className="mb-2 text-xs text-foreground/60">I en tabell etter ingrediensene, for eksempel «Opprinnelse» og «Norge».</p>
          <ul className="space-y-2">
            {details.map((d, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2">
                <input value={d.label} onChange={(e) => setDetails((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={40} placeholder="Opprinnelse" aria-label={`Navn på opplysning ${i + 1}`} className={input} />
                <input value={d.value} onChange={(e) => setDetails((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} maxLength={300} placeholder="Norge" aria-label={`Opplysning ${i + 1}`} className={input} />
                <button type="button" onClick={() => setDetails((l) => l.filter((_, j) => j !== i))} aria-label={`Fjern opplysning ${i + 1}`} className="flex h-10 w-10 items-center justify-center rounded-xl border text-foreground/60 hover:bg-secondary">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {details.length < 8 && (
            <button type="button" onClick={() => setDetails((l) => [...l, { label: "", value: "" }])} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4">
              <Plus className="h-4 w-4" /> Legg til opplysning
            </button>
          )}
        </div>
        <Toggle checked={ownPromises} onChange={setOwnPromises} label="Egne løfter" hint="I stedet for standardlinjene om frakt, levering og angrerett. Én per linje, tomt = ingen." />
        {ownPromises && <textarea value={promises} onChange={(e) => setPromises(e.target.value)} rows={3} placeholder="Sendes med Posten/Bring til et hentested" aria-label="Løftene, ett per linje" className={area} />}
      </section>

      {compact && <p className="text-xs text-muted-foreground">Lagres med en gang, ikke i utkastet, og vises i butikken til høyre.</p>}
      <Button onClick={save} disabled={pending} className={compact ? "sticky bottom-0 w-full rounded-full" : "rounded-full"}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre
      </Button>
    </div>
  );
}
