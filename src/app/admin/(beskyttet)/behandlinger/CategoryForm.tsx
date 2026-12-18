"use client";

import { useActionState, useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/lib/treatment-theme";
import { cn } from "@/lib/utils";
import { saveCategory } from "./actions";

const inputClass =
  "h-10 w-full rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

interface Props {
  category?: { slug: string; name: string; shortName: string; intro: string };
  /** The colour and icon the category shows now (or the suggestion for a new one) */
  look: { color: string; icon: string };
}

/** Edit a category's name, intro, colour and icon, or create a new category (no `category`) */
export default function CategoryForm({ category, look }: Props) {
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState(look.color);
  const [icon, setIcon] = useState(look.icon);
  const [state, action, pending] = useActionState(async (prev: { error?: string }, formData: FormData) => {
    const result = await saveCategory(prev, formData);
    if (!result.error) setOpen(false); // saved: close the form
    return result;
  }, {});

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-sm text-foreground/65 hover:text-foreground">
        {category ? <Pencil className="h-3.5 w-3.5" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
        {category ? "Rediger kategori" : "Ny kategori"}
      </button>
    );
  }

  return (
    <form action={action} className="mt-3 space-y-3 rounded-xl border bg-background p-4">
      {category && <input type="hidden" name="slug" value={category.slug} />}
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="icon" value={icon} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Navn</span>
          <input name="name" required maxLength={80} defaultValue={category?.name} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Kort navn (på merker)</span>
          <input name="shortName" maxLength={40} defaultValue={category?.shortName} className={inputClass} />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Introtekst</span>
        <textarea name="intro" rows={2} maxLength={400} defaultValue={category?.intro} className={`${inputClass} h-auto py-2`} />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Farge</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_COLORS).map(([key, c]) => (
            <button
              key={key}
              type="button"
              onClick={() => setColor(key)}
              aria-pressed={color === key}
              title={c.label}
              aria-label={c.label}
              className={cn(
                "h-8 w-8 rounded-full ring-offset-2 ring-offset-background transition-shadow",
                color === key ? "ring-2 ring-foreground" : "hover:ring-2 hover:ring-foreground/30"
              )}
              style={{ backgroundColor: c.swatch }}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Ikon</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_ICONS).map(([key, { label, icon: Icon }]) => (
            <button
              key={key}
              type="button"
              onClick={() => setIcon(key)}
              aria-pressed={icon === key}
              title={label}
              aria-label={label}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full border",
                icon === key ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-secondary"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </fieldset>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending} className="rounded-full">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Lagre
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} className="rounded-full">
          Avbryt
        </Button>
      </div>
    </form>
  );
}
