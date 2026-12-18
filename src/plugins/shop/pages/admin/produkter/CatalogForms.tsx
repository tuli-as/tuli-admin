"use client";

import { useActionState, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import { deleteBrand, deleteCategory, saveBrand, saveCategory } from "./katalog-actions";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const textareaClass = "w-full rounded-xl border bg-background px-4 py-3 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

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

function ErrorText({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      {error}
    </p>
  ) : null;
}

export interface CategoryValues {
  slug?: string;
  name: string;
  group: string;
  description: string;
  image: string;
}

export function CategoryForm({ initial }: { initial: CategoryValues }) {
  const [state, action, pending] = useActionState(saveCategory, {});
  const [images, setImages] = useState(initial.image ? [initial.image] : []);

  return (
    <form action={action} className="glass-kort rounded-[22px] space-y-5 p-5 md:p-6">
      {initial.slug && <input type="hidden" name="existing" value={initial.slug} />}
      <input type="hidden" name="image" value={images[0] ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Navn" htmlFor="name">
          <input id="name" name="name" required maxLength={60} defaultValue={initial.name} className={inputClass} />
        </Field>
        <Field label="Plass i nettbutikken" htmlFor="group" hint="«Egen fane» gir en fane ved siden av Ansikt og Kropp, slik Makeup har.">
          <select id="group" name="group" defaultValue={initial.slug ? initial.group : "Ansikt"} className={inputClass}>
            <option value="Ansikt">Under Ansikt</option>
            <option value="Kropp">Under Kropp</option>
            <option value="">Egen fane</option>
          </select>
        </Field>
      </div>
      <Field label="Beskrivelse (valgfritt)" htmlFor="description" hint="Vises øverst på kategorisiden og hjelper Google.">
        <textarea id="description" name="description" rows={3} maxLength={600} defaultValue={initial.description} className={textareaClass} />
      </Field>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Bilde (valgfritt)</p>
        <ImageManager images={images} onChange={setImages} namePrefix={initial.slug || "kategori"} max={1} />
      </div>
      <ErrorText error={state.error} />
      <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre kategori
      </Button>
    </form>
  );
}

export interface BrandValues {
  slug?: string;
  name: string;
  description: string;
  logo: string;
}

export function BrandForm({ initial }: { initial: BrandValues }) {
  const [state, action, pending] = useActionState(saveBrand, {});
  const [logos, setLogos] = useState(initial.logo ? [initial.logo] : []);

  return (
    <form action={action} className="glass-kort rounded-[22px] space-y-5 p-5 md:p-6">
      {initial.slug && <input type="hidden" name="existing" value={initial.slug} />}
      <input type="hidden" name="logo" value={logos[0] ?? ""} />
      <Field label="Navn" htmlFor="name">
        <input id="name" name="name" required maxLength={80} defaultValue={initial.name} className={inputClass} />
      </Field>
      <Field label="Om merket (valgfritt)" htmlFor="description" hint="Vises på merkesiden.">
        <textarea id="description" name="description" rows={4} maxLength={1200} defaultValue={initial.description} className={textareaClass} />
      </Field>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Logo (valgfritt)</p>
        <ImageManager images={logos} onChange={setLogos} namePrefix={initial.slug || "merke"} max={1} />
      </div>
      <ErrorText error={state.error} />
      <Button type="submit" disabled={pending} className="h-11 rounded-full px-6">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Lagre merke
      </Button>
    </form>
  );
}

/** Delete a category or brand; its products are moved to the one chosen */
export function DeleteWithMove({
  kind,
  slug,
  name,
  productCount,
  options,
}: {
  kind: "category" | "brand";
  slug: string;
  name: string;
  productCount: number;
  options: { slug: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(kind === "category" ? deleteCategory : deleteBrand, {});
  const label = kind === "category" ? "kategorien" : "merket";
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Slette ${label} «${name}»?`)) e.preventDefault();
      }}
      className="space-y-3 rounded-2xl border border-dashed p-5 text-sm"
    >
      <input type="hidden" name="slug" value={slug} />
      <p className="font-medium">Slett {label}</p>
      {productCount > 0 && (
        <label className="block">
          <span className="mb-1.5 block text-foreground/70">
            {productCount} {productCount === 1 ? "produkt" : "produkter"} flyttes til:
          </span>
          <select name="moveTo" required className={inputClass}>
            <option value="">Velg …</option>
            {kind === "brand" && <option value="-">Uten merke</option>}
            {options.map((o) => (
              <option key={o.slug} value={o.slug}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {state.error && (
        <p role="alert" className="text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-1.5 text-danger underline-offset-4 hover:underline disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" aria-hidden />} Slett {label}
      </button>
    </form>
  );
}
