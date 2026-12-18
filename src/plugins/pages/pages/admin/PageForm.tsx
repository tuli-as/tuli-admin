"use client";

import { useActionState, useState } from "react";
import Link from "@/components/admin/Link";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { CONSENT_LINK, ownTextFor } from "../../shared/own-texts";
import { savePage } from "./actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const textareaClass = "w-full rounded-xl border bg-background px-4 py-3 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

export interface PageFormValues {
  id?: number;
  slug: string;
  title: string;
  intro: string;
  image: string;
  gallery: string[];
  body: string;
  published: boolean;
  inFooter: boolean;
  showContact: boolean;
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="glass-kort rounded-[22px] p-5 md:p-6">
      <h2 className="font-medium">{title}</h2>
      {description && <p className="mt-1 text-sm text-foreground/65">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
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

/** host: the business's domain, shown in front of the address field */
export default function PageForm({ initial, host }: { initial: PageFormValues; host: string }) {
  const [state, action, pending] = useActionState(savePage, {});
  const [image, setImage] = useState(initial.image ? [initial.image] : []);
  const [gallery, setGallery] = useState(initial.gallery);
  // The business's own terms or privacy policy: a title, a date and the text
  const own = ownTextFor(initial.slug);

  return (
    <form action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {own && <input type="hidden" name="ownText" value={own.slug} />}
      <input type="hidden" name="image" value={image[0] ?? ""} />
      {gallery.map((url) => (
        <input key={url} type="hidden" name="gallery" value={url} />
      ))}

      <Card title="Side">
        <Field label="Tittel" htmlFor="title">
          <input id="title" name="title" required maxLength={120} defaultValue={initial.title} className={inputClass} />
        </Field>
        {own ? (
          <Field label="Under tittelen" htmlFor="intro" hint="For eksempel datoen teksten sist ble endret.">
            <input id="intro" name="intro" maxLength={400} defaultValue={initial.intro} placeholder="Sist oppdatert …" className={inputClass} />
          </Field>
        ) : (
          <>
            <Field label="Ingress" htmlFor="intro" hint="En kort tekst under tittelen. Brukes også i Google-søk.">
              <textarea id="intro" name="intro" rows={3} maxLength={400} defaultValue={initial.intro} className={textareaClass} />
            </Field>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Toppbilde</p>
              <ImageManager images={image} onChange={setImage} namePrefix={initial.slug || "side"} max={1} />
            </div>
          </>
        )}
      </Card>

      <section className="space-y-2">
        <h2 className="font-medium">Tekst</h2>
        <p className="text-sm text-foreground/65">
          {own
            ? `Bruk «Mellomtittel» for hver del. Fra fire deler får siden en innholdsliste øverst. En lenke til ${CONSENT_LINK} lar besøkende endre valget om informasjonskapsler.`
            : "Bruk «Mellomtittel» for hver del, og punktliste for ting som «dette får du»."}
        </p>
        <RichTextEditor name="body" initialHtml={initial.body} />
      </section>

      {!own && (
        <Card title="Bilder" description="Vises under teksten, for eksempel bilder av rommene. Dra for å endre rekkefølgen.">
          <ImageManager images={gallery} onChange={setGallery} namePrefix={initial.slug || "side"} max={24} />
        </Card>
      )}

      <Card title="Publisering">
        {!own && (
          <Field label="Adresse" htmlFor="slug" hint="Lages fra tittelen hvis den står tom. Bruk korte ord med bindestrek.">
            <div className="flex items-center rounded-xl border bg-background focus-within:ring-2 focus-within:ring-ring">
              <span className="pl-4 text-[15px] text-foreground/50">{host}/</span>
              <input
                id="slug"
                name="slug"
                maxLength={80}
                defaultValue={initial.slug}
                className="h-11 min-w-0 flex-1 rounded-r-xl bg-transparent pr-4 text-[15px] focus:outline-none"
              />
            </div>
          </Field>
        )}
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="published" defaultChecked={initial.published} className="h-4 w-4 accent-primary" />
          {own ? `Publisert (vises på ${host}/${own.slug} i stedet for standardteksten)` : "Publisert (synlig på nettsiden)"}
        </label>
        {!own && (
          <>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="inFooter" defaultChecked={initial.inFooter} className="h-4 w-4 accent-primary" />
              Lenke i footeren (under «Snarveier»)
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" name="showContact" defaultChecked={initial.showContact} className="h-4 w-4 accent-primary" />
              Vis «Ta kontakt» med e-post og telefon nederst
            </label>
          </>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre
        </Button>
        {initial.id && initial.published && (
          <Link href={`/${initial.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4">
            Se siden <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
