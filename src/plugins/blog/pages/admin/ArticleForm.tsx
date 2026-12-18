"use client";

import { useActionState, useState } from "react";
import Link from "@/components/admin/Link";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { saveArticle } from "./actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const textareaClass = "w-full rounded-xl border bg-background px-4 py-3 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

export interface ArticleFormValues {
  id?: number;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  image: string;
  author: string;
  published: boolean;
  /** YYYY-MM-DD */
  publishedAt: string;
  /** Published before: the address can no longer change */
  slugLocked: boolean;
  seoTitle: string;
  seoDescription: string;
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

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={value.length > max ? "text-danger" : ""}>{value.length}/{max}</span>;
}

/** host: the business's domain, shown in front of the address field */
export default function ArticleForm({ initial, host }: { initial: ArticleFormValues; host: string }) {
  const [state, action, pending] = useActionState(saveArticle, {});
  const [images, setImages] = useState(initial.image ? [initial.image] : []);
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription);

  return (
    <form action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="image" value={images[0] ?? ""} />

      <Card title="Artikkel">
        <Field label="Tittel" htmlFor="title">
          <input id="title" name="title" required maxLength={160} defaultValue={initial.title} className={inputClass} />
        </Field>
        <Field
          label="Ingress"
          htmlFor="excerpt"
          hint="To–tre setninger som oppsummerer artikkelen. Vises i artikkellisten og i Google-søk."
        >
          <textarea
            id="excerpt"
            name="excerpt"
            rows={3}
            maxLength={400}
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            className={textareaClass}
          />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Forsidebilde</p>
          <ImageManager images={images} onChange={setImages} namePrefix={initial.slug || "artikkel"} max={1} />
          <p className="text-xs text-muted-foreground">Vises øverst i artikkelen, i listen og når artikkelen deles.</p>
        </div>
      </Card>

      <section className="space-y-2">
        <h2 className="font-medium">Tekst</h2>
        <p className="text-sm text-foreground/65">
          Bruk «Mellomtittel» for hver del av artikkelen. Det gjør teksten lettere å lese og hjelper Google.
        </p>
        <RichTextEditor name="body" initialHtml={initial.body} />
      </section>

      <Card title="Publisering">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Forfatter" htmlFor="author">
            <input id="author" name="author" maxLength={80} defaultValue={initial.author} className={inputClass} />
          </Field>
          <Field label="Dato" htmlFor="publishedAt" hint="Tom = i dag når den publiseres. En dato fram i tid publiserer den da.">
            <input id="publishedAt" name="publishedAt" type="date" defaultValue={initial.publishedAt} className={inputClass} />
          </Field>
        </div>
        <Field
          label="Adresse"
          htmlFor="slug"
          hint={initial.slugLocked ? "Adressen endres ikke etter at artikkelen er publisert, så lenker og Google fortsatt virker." : "Lages fra tittelen hvis den står tom."}
        >
          <div className="flex items-center rounded-xl border bg-background focus-within:ring-2 focus-within:ring-ring">
            <span className="pl-4 text-[15px] text-foreground/50">{host}/blogg/</span>
            <input
              id="slug"
              name="slug"
              maxLength={120}
              defaultValue={initial.slug}
              readOnly={initial.slugLocked}
              className="h-11 min-w-0 flex-1 rounded-r-xl bg-transparent pr-4 text-[15px] focus:outline-none read-only:text-foreground/60"
            />
          </div>
        </Field>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="published" defaultChecked={initial.published} className="h-4 w-4 accent-primary" />
          Publisert (synlig på nettsiden)
        </label>
      </Card>

      <details className="glass-kort rounded-[22px] group p-5 md:p-6">
        <summary className="cursor-pointer list-none font-medium">
          Google (valgfritt) <span className="font-normal text-foreground/60">– egen tittel og beskrivelse i søkeresultatet</span>
        </summary>
        <div className="mt-4 space-y-4">
          <Field label="Tittel i Google" htmlFor="seoTitle" hint="Tom = artikkelens tittel. Hold den under 60 tegn.">
            <input
              id="seoTitle"
              name="seoTitle"
              maxLength={70}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className={inputClass}
            />
            <p className="text-right text-xs text-muted-foreground">
              <Counter value={seoTitle} max={60} />
            </p>
          </Field>
          <Field label="Beskrivelse i Google" htmlFor="seoDescription" hint="Tom = ingressen. Hold den under 155 tegn.">
            <textarea
              id="seoDescription"
              name="seoDescription"
              rows={2}
              maxLength={170}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className={textareaClass}
            />
            <p className="text-right text-xs text-muted-foreground">
              <Counter value={seoDescription || excerpt} max={155} />
            </p>
          </Field>
        </div>
      </details>

      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre artikkel
        </Button>
        {initial.id && initial.published && (
          <Link
            href={`/blogg/${initial.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground"
          >
            Se artikkelen <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </form>
  );
}
