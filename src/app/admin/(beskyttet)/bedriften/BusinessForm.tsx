"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import { inputClass } from "@/components/admin/form-styles";
import type { BusinessInput } from "@/lib/tenant/self-serve";
import { saveBusinessAction } from "./actions";

const area = `${inputClass} h-auto py-2`;

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** A card of the form: a title, what it is used for, and the fields */
function Part({ id, title, text, children }: { id: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-tittel`} className="glass-kort scroll-mt-6 rounded-[22px] p-5 md:p-6">
      <h2 id={`${id}-tittel`} className="text-lg">
        {title}
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** The details of Bedriften min (page.tsx), saved together with «Lagre» */
export default function BusinessForm({ initial, readOnly }: { initial: BusinessInput; readOnly: boolean }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const set = (patch: Partial<BusinessInput>) => setV((x) => ({ ...x, ...patch }));
  const changed = JSON.stringify(v) !== JSON.stringify(saved);
  const save = () =>
    start(async () => {
      const error = await saveBusinessAction(v);
      if (error) return void toast.error(error);
      setSaved(v);
      toast.success("Lagret. Nettsiden, e-postene og kvitteringene bruker det nye.");
    });

  return (
    <fieldset disabled={readOnly || pending} className="space-y-4">
      <Part id="kontakt" title="Navn og kontakt" text="På nettsiden (øverst, under Kontakt og i footeren), i e-postene til kundene og på kvitteringene.">
        <Field label="Navnet kundene ser" hint="Det kundene kjenner dere som, for eksempel på skiltet. Det juridiske navnet følger organisasjonsnummeret.">
          <input value={v.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} required autoComplete="organization" className={inputClass} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefon">
            <input type="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={30} autoComplete="tel" className={inputClass} />
          </Field>
          <Field label="E-post" hint="Kundene svarer hit.">
            <input type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} maxLength={120} autoComplete="email" className={inputClass} />
          </Field>
        </div>
        <Field label="Adresse" hint="Gate, postnummer og sted, for eksempel «Storgata 1, 0155 Oslo».">
          <input value={v.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} autoComplete="street-address" className={inputClass} />
        </Field>
        <Field label="Åpningstider" hint="Én linje per dag eller periode, for eksempel «Mandag–fredag: 09–17».">
          <textarea value={v.openingHours} onChange={(e) => set({ openingHours: e.target.value })} rows={4} maxLength={1000} className={area} />
        </Field>
      </Part>

      <Part id="logo" title="Logo og ikon" text="Logoen øverst på nettsiden og i e-postene. Ikonet vises i fanen i nettleseren og på hjemskjermen.">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-sm font-medium">Logo</span>
            <ImageManager images={v.logo ? [v.logo] : []} onChange={(images) => set({ logo: images[0] ?? "" })} namePrefix="bedriften/logo" max={1} />
            <span className="mt-1 block text-xs text-muted-foreground">PNG eller SVG med gjennomsiktig bakgrunn blir finest.</span>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium">Ikon (favicon)</span>
            <ImageManager images={v.icon ? [v.icon] : []} onChange={(images) => set({ icon: images[0] ?? "" })} namePrefix="bedriften/ikon" max={1} />
            <span className="mt-1 block text-xs text-muted-foreground">Kvadratisk, minst 512 × 512 piksler. Uten ikon brukes Tulis.</span>
          </div>
        </div>
      </Part>

      {!readOnly && (
        // Stays in view at the bottom while the form scrolls, on glass so the fields under it do not show through
        <div className="glass-kort sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-full py-2 pl-5 pr-2">
          <span role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className={`h-2 w-2 rounded-full ${changed ? "bg-warn" : "bg-ok"}`} aria-hidden />
            {changed ? "Endringer som ikke er lagret" : "Alt er lagret"}
          </span>
          <Button onClick={save} disabled={pending || !changed} className="rounded-full">
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Lagre
          </Button>
        </div>
      )}
    </fieldset>
  );
}
