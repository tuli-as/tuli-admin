"use client";

import ImageManager from "@/components/admin/ImageManager";
import { inputClass } from "@/components/admin/form-styles";
import { Field } from "./controls";

/** One text on a function's page, as the builder gets it (rediger/page.tsx) */
export interface TextsField {
  key: string;
  label: string;
  hint?: string;
  rows?: number;
  image?: boolean;
  /** The business's own text, or empty */
  value: string;
  /** What the page shows when the field is empty */
  standard: string;
}

export interface TextsPage {
  id: string;
  label: string;
  href: string;
  fields: TextsField[];
}

const area = "w-full rounded-xl border bg-background px-3 py-2 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

/**
 * The texts on a function's own page (Gavekort, Kundeklubb, Behandlinger), beside the page in the builder
 * (Ryan 2026-12-15). Part of the draft (Ryan 2026-12-16): a change goes into the builder's working copy
 * like every other change, shows in the preview, and comes on the website with «Publiser». Only the fields
 * that differ from the published text are kept (`changes`), so a business's other texts stay as they are.
 */
export default function TextsForm({
  page,
  changes,
  onChange,
}: {
  page: TextsPage;
  /** The changes in the draft: the text, or "" = back to the standard one */
  changes: Record<string, string>;
  /** A field written in; `published` is what it is on the website now */
  onChange: (key: string, value: string, published: string) => void;
}) {
  const valueOf = (f: TextsField) => (f.key in changes ? changes[f.key] : f.value);
  return (
    <div className="space-y-5">
      <p className="text-xs text-foreground/65">Et tomt felt viser standardteksten, som står i feltet i grått.</p>
      {page.fields.map((f) =>
        f.image ? (
          <div key={f.key} className="space-y-1.5">
            <span className="block text-sm font-medium">{f.label}</span>
            <ImageManager images={valueOf(f) ? [valueOf(f)] : []} onChange={(images) => onChange(f.key, images[0] ?? "", f.value)} namePrefix={`nettside${page.href}`} max={1} />
            <span className="block text-xs text-foreground/60">Uten bilde fyller teksten hele bredden.</span>
          </div>
        ) : (
          <Field key={f.key} label={f.label} hint={[f.hint, !f.standard && "Tom = vises ikke."].filter(Boolean).join(" ") || undefined}>
            {f.rows ? (
              <textarea value={valueOf(f)} onChange={(e) => onChange(f.key, e.target.value, f.value)} placeholder={f.standard} rows={f.rows} maxLength={2000} className={area} />
            ) : (
              <input value={valueOf(f)} onChange={(e) => onChange(f.key, e.target.value, f.value)} placeholder={f.standard} maxLength={300} className={inputClass} />
            )}
          </Field>
        ),
      )}
    </div>
  );
}
