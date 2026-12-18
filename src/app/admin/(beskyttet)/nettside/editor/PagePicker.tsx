"use client";

import { useId, useState } from "react";
import { FileText, Home, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { PAGE_TEMPLATES, type PageTemplate } from "@/lib/tenant/site-design";
import type { SitePage } from "@/lib/tenant/types";
import { inputClass } from "@/components/admin/form-styles";

/**
 * The page being edited, at the top of the panel (Ryan 2026-11-22): the home page or one of the owner's
 * own pages (Mine sider), and «Ny side», which makes a page from a template.
 */
export default function PagePicker({
  pages,
  current,
  onSelect,
  onCreate,
  canCreate,
  startNew = false,
  startTemplate,
  compact = false,
  fixed = [],
}: {
  /** The template chosen when «Ny side» opens by itself (startNew) */
  startTemplate?: string;
  /** The template's own pages after Forsiden (Om oss, Nettbutikken), by their id in the builder */
  fixed?: { id: string; label: string }[];
  /** In the builder's toolbar: one row, without the heading */
  compact?: boolean;
  pages: SitePage[];
  /** "forside" or a page's id */
  current: string;
  onSelect: (id: string) => void;
  onCreate: (template: PageTemplate, title: string) => void;
  /** «Egne sider» is on */
  canCreate: boolean;
  startNew?: boolean;
}) {
  const [open, setOpen] = useState(startNew && canCreate);
  const [template, setTemplate] = useState<PageTemplate>(() => PAGE_TEMPLATES.find((t) => t.id === startTemplate) ?? PAGE_TEMPLATES[0]);
  const [title, setTitle] = useState("");
  const selectId = useId();
  const hasAbout = pages.some((p) => p.slug === "om-oss");
  // Om oss can only be made once: with one already, the first other template is chosen
  const chosen = template.id === "om-oss" && hasAbout ? (PAGE_TEMPLATES.find((t) => t.id !== "om-oss") ?? template) : template;

  return (
    <div className={compact ? "" : "border-b pb-3"}>
      <label className={compact ? "sr-only" : "mb-1 block text-xs font-medium text-foreground/60"} htmlFor={selectId}>
        Siden du redigerer
      </label>
      <div className="flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          {current === "forside" || fixed.some((p) => p.id === current) ? (
            <Home className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/50" aria-hidden />
          ) : (
            <FileText className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/50" aria-hidden />
          )}
          <select id={selectId} value={current} onChange={(e) => onSelect(e.target.value)} className={cn(inputClass, "h-9 pl-8 text-sm font-medium")}>
            <option value="forside">Forsiden</option>
            {fixed.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            title="Ny side"
            aria-label="Ny side"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FEB305] text-[#282118] hover:bg-[#F2A900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogTitle>Ny side</DialogTitle>
          <DialogDescription>Velg en mal å begynne med. Alt kan endres etterpå, og siden legges i menyen.</DialogDescription>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(chosen, title.trim());
              setTitle("");
              setOpen(false);
            }}
            className="space-y-4"
          >
            <ul className="grid gap-2 sm:grid-cols-3">
              {PAGE_TEMPLATES.map((t) => {
                const taken = t.id === "om-oss" && hasAbout;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setTemplate(t)}
                      disabled={taken}
                      aria-pressed={chosen.id === t.id}
                      className={cn(
                        "h-full w-full rounded-xl border bg-card p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50",
                        chosen.id === t.id ? "border-primary bg-accent" : "hover:border-primary/50"
                      )}
                    >
                      <span className="block text-sm font-medium">{t.label}</span>
                      <span className="mt-0.5 block text-xs text-foreground/65">{taken ? "Dere har allerede en Om oss-side." : t.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Navnet på siden</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={chosen.title} className={inputClass} />
              <span className="mt-1 block text-xs text-foreground/60">Står øverst på siden og i menyen.{chosen.id === "om-oss" && " Om oss-siden erstatter den enkle Om oss-siden."}</span>
            </label>
            <button type="submit" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <Plus className="h-4 w-4" aria-hidden /> Lag siden
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
