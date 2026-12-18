"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { saveNewsletter } from "./actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

export interface NewsletterFormValues {
  id?: number;
  subject: string;
  preheader: string;
  image: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
}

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

export default function NewsletterForm({ initial }: { initial: NewsletterFormValues }) {
  const [state, action, pending] = useActionState(saveNewsletter, {});
  const [images, setImages] = useState(initial.image ? [initial.image] : []);

  return (
    <form action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="image" value={images[0] ?? ""} />

      <section className="glass-kort rounded-[22px] space-y-4 p-5 md:p-6">
        <Field label="Emnelinje" htmlFor="subject" hint="Det mottakerne ser i innboksen. Kort og konkret, f.eks. «20 % på alle serum denne uka».">
          <input id="subject" name="subject" required maxLength={150} defaultValue={initial.subject} className={inputClass} />
        </Field>
        <Field label="Forhåndstekst (valgfritt)" htmlFor="preheader" hint="Den grå teksten etter emnet i innboksen.">
          <input id="preheader" name="preheader" maxLength={150} defaultValue={initial.preheader} className={inputClass} />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Bilde øverst (valgfritt)</p>
          <ImageManager images={images} onChange={setImages} namePrefix="nyhetsbrev" max={1} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Tekst</h2>
        <RichTextEditor name="body" initialHtml={initial.body} />
      </section>

      <section className="glass-kort rounded-[22px] grid gap-4 p-5 sm:grid-cols-2 md:p-6">
        <Field label="Knapp (valgfritt)" htmlFor="buttonLabel" hint="F.eks. «Se tilbudene» eller «Bestill time».">
          <input id="buttonLabel" name="buttonLabel" maxLength={40} defaultValue={initial.buttonLabel} className={inputClass} />
        </Field>
        <Field label="Knappens lenke" htmlFor="buttonUrl" hint="F.eks. /produkter eller /behandlinger/mikroneedling.">
          <input id="buttonUrl" name="buttonUrl" maxLength={500} defaultValue={initial.buttonUrl} className={inputClass} />
        </Field>
      </section>

      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre og forhåndsvis
      </Button>
    </form>
  );
}
