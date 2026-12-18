"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/admin/form-styles";
import type { SiteLink } from "@/lib/tenant/types";
import { safeHref } from "@/lib/tenant/rich-text";

const OTHER = "__adresse";

/**
 * Where a link or a button goes (Ryan 2026-11-22): a page on the site, or another address (https, an
 * e-mail with mailto: or a phone number with tel:). The server checks it again (self-serve.ts).
 */
export function LinkPicker({ value, onChange, options, label = "Hvor den går", none }: { value: string; onChange: (href: string) => void; options: SiteLink[]; label?: string; /** It may go nowhere: what that is called («Ingen lenke») */ none?: string }) {
  const [other, setOther] = useState(Boolean(value) && !value.startsWith("/"));
  // A page, and a section on it (#sortene, Ryan 2026-11-26)
  const [page, section = ""] = value.startsWith("/") ? value.split("#") : [value];
  const known = options.some((o) => o.href === page);
  const wrong = other && value.trim() !== "" && value.trim() !== "https://" && !safeHref(value);
  return (
    <div className="space-y-1.5">
      <select
        value={other ? OTHER : page}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setOther(true);
            onChange(value && !value.startsWith("/") ? value : "https://");
          } else {
            setOther(false);
            onChange(e.target.value && section ? `${e.target.value}#${section}` : e.target.value);
          }
        }}
        aria-label={label}
        className={cn(inputClass, "h-8 px-2 text-sm")}
      >
        {none !== undefined && <option value="">{none}</option>}
        {!other && !known && (value || none === undefined) && <option value={page}>{page ? `Ikke tilgjengelig (${page})` : "Velg en side"}</option>}
        <optgroup label="Sider på nettsiden">
          {options.map((o) => (
            <option key={o.href} value={o.href}>
              {o.label}
            </option>
          ))}
        </optgroup>
        <option value={OTHER}>Annen adresse …</option>
      </select>
      {/* A section on the page, by its address (Adresse på siden in the section's settings) */}
      {!other && page && (
        <label className="flex items-center gap-1.5 text-xs text-foreground/60">
          Til en seksjon (valgfritt) #
          <input
            value={section}
            onChange={(e) => {
              const s = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
              onChange(s ? `${page}#${s}` : page);
            }}
            placeholder="sortene"
            aria-label="Seksjonen på siden"
            className={cn(inputClass, "h-7 min-w-0 flex-1 px-2 text-xs")}
          />
        </label>
      )}
      {other && (
        <>
          <input
            type="url"
            inputMode="url"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
            placeholder="https://"
            aria-label="Adressen"
            aria-invalid={wrong || undefined}
            className={cn(inputClass, "h-8 px-2.5 text-sm", wrong && "border-destructive")}
          />
          <p className={cn("text-xs", wrong ? "text-destructive" : "text-foreground/60")}>
            {wrong ? "Skriv hele adressen, med https:// foran." : "Åpnes i en ny fane. Også mailto: for e-post og tel: for telefon."}
          </p>
        </>
      )}
    </div>
  );
}

// The small controls of the website editor (Ryan 2026-11-22): fields, and lists of links that can be put
// in order.

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-foreground/60">{hint}</span>}
    </label>
  );
}

export const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export const iconButton =
  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-foreground/60 hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-primary";

/** Links in an order: a name and a page each, moved up and down, removed and added */
export function LinkList({
  name,
  initial,
  options,
  max,
  addLabel,
  empty,
  keepDefault = false,
  wideChoice = false,
  value,
  onChange,
}: {
  name: string;
  initial: SiteLink[];
  /** Kept by the form instead (the menu: new pages are added to it) */
  value?: SiteLink[];
  onChange?: (links: SiteLink[]) => void;
  /** Nothing chosen yet means «the default ones»: the list is sent only once it is changed */
  keepDefault?: boolean;
  /** The menu: a link can be shown only on large screens (SiteLink.wide) */
  wideChoice?: boolean;
  options: SiteLink[];
  max: number;
  addLabel: string;
  empty: string;
}) {
  const [own, setOwn] = useState(initial);
  const links = value ?? own;
  const [touched, setTouched] = useState(false);
  const setLinks = (next: SiteLink[] | ((l: SiteLink[]) => SiteLink[])) => {
    setTouched(true);
    const list = typeof next === "function" ? next(links) : next;
    if (onChange) onChange(list);
    else setOwn(list);
  };
  const set = (i: number, patch: Partial<SiteLink>) => setLinks((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-2">
      {(!keepDefault || touched) && <input type="hidden" name={name} value={JSON.stringify(links)} />}
      {links.length === 0 && <p className="text-xs text-foreground/60">{touched ? "Ingen." : empty}</p>}
      <ul className="space-y-2">
        {links.map((l, i) => (
          <li key={i} className="rounded-xl border bg-background p-2">
            <div className="flex items-center gap-1">
              <input
                value={l.label}
                onChange={(e) => set(i, { label: e.target.value })}
                maxLength={40}
                aria-label="Teksten"
                placeholder="Teksten"
                className={cn(inputClass, "h-8 min-w-0 flex-1 px-2.5 text-sm")}
              />
              <button type="button" onClick={() => setLinks((x) => move(x, i, i - 1))} disabled={i === 0} aria-label="Flytt opp" className={iconButton}>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" onClick={() => setLinks((x) => move(x, i, i + 1))} disabled={i === links.length - 1} aria-label="Flytt ned" className={iconButton}>
                <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" onClick={() => setLinks((x) => x.filter((_, j) => j !== i))} aria-label="Fjern" className={iconButton}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="mt-1.5">
              <LinkPicker value={l.href} onChange={(href) => set(i, { href, label: l.label || options.find((o) => o.href === href)?.label || "" })} options={options} label="Hvor den går" />
            </div>
            {wideChoice && (
              <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs text-foreground/70">
                <input type="checkbox" checked={Boolean(l.wide)} onChange={(e) => set(i, { wide: e.target.checked ? true : undefined })} className="h-3.5 w-3.5 accent-[var(--primary)]" />
                Bare på store skjermer
              </label>
            )}
          </li>
        ))}
      </ul>
      {links.length < max && (
        <button
          type="button"
          onClick={() => {
            const next = options.find((o) => !links.some((l) => l.href === o.href)) ?? options[0];
            if (next) setLinks((x) => [...x, { ...next }]);
          }}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <Plus className="h-4 w-4" aria-hidden /> {addLabel}
        </button>
      )}
    </div>
  );
}

/** Points, questions or quotes: a heading and a text each, in an order */
export function ItemList<T extends { title: string; text?: string }>({
  items,
  onChange,
  labels,
  max = 8,
  extra,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  labels: { title: string; text: string; add: string };
  max?: number;
  /** More fields for each (a review's stars and where it is from) */
  extra?: (item: T, set: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  const set = (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="rounded-xl border bg-background p-2">
            <div className="flex items-center gap-1">
              <input value={item.title} onChange={(e) => set(i, { title: e.target.value } as Partial<T>)} maxLength={160} aria-label={labels.title} placeholder={labels.title} className={cn(inputClass, "h-8 min-w-0 flex-1 px-2.5 text-sm")} />
              <button type="button" onClick={() => onChange(move(items, i, i - 1))} disabled={i === 0} aria-label="Flytt opp" className={iconButton}>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" onClick={() => onChange(move(items, i, i + 1))} disabled={i === items.length - 1} aria-label="Flytt ned" className={iconButton}>
                <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Fjern" className={iconButton}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <textarea value={item.text ?? ""} onChange={(e) => set(i, { text: e.target.value } as Partial<T>)} rows={2} maxLength={1000} aria-label={labels.text} placeholder={labels.text} className={cn(inputClass, "mt-1.5 h-auto px-2.5 py-1.5 text-sm")} />
            {extra?.(item, (patch) => set(i, patch))}
          </li>
        ))}
      </ul>
      {items.length < max && (
        <button type="button" onClick={() => onChange([...items, { title: "", text: "" } as T])} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <Plus className="h-4 w-4" aria-hidden /> {labels.add}
        </button>
      )}
    </div>
  );
}

/**
 * A background: none (the page's own, or see-through for the header), one of the site's own surfaces
 * made from its colour, or a colour of the owner's. With `name` it is sent with the form.
 */
export function SurfacePicker({
  label,
  value,
  onChange,
  name,
  noneLabel = "Standard",
  themeColor,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  name?: string;
  noneLabel?: string;
  themeColor: string;
}) {
  const custom = value?.startsWith("#") ? value : undefined;
  const swatch: Record<string, string> = {
    hvit: "#ffffff",
    lys: `color-mix(in oklab, ${themeColor} 12%, #faf8f4)`,
    farge: themeColor,
    mork: `color-mix(in oklab, ${themeColor} 35%, #000)`,
  };
  const options = [
    { value: undefined, label: noneLabel },
    { value: "hvit", label: "Hvit" },
    { value: "lys", label: "Lys" },
    { value: "farge", label: "Farge" },
    { value: "mork", label: "Mørk" },
  ];
  return (
    <fieldset>
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value ?? "ingen"}
              type="button"
              onClick={() => onChange(o.value)}
              aria-pressed={on}
              title={o.label}
              className={cn(
                "grid h-8 w-8 place-items-center rounded-full border text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                on ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "hover:scale-105"
              )}
              style={o.value ? { background: swatch[o.value] } : undefined}
            >
              {!o.value && <span className="block h-px w-5 rotate-45 bg-foreground/40" aria-hidden />}
              <span className="sr-only">{o.label}</span>
            </button>
          );
        })}
        <label
          title="Egen farge"
          className={cn(
            "relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary",
            custom && "ring-2 ring-primary ring-offset-2 ring-offset-card"
          )}
          style={{ background: custom ?? "conic-gradient(#ef4444,#f59e0b,#22c55e,#3b82f6,#a855f7,#ef4444)" }}
        >
          <input type="color" value={custom ?? "#ffffff"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Egen farge" />
        </label>
      </div>
      <p className="mt-1 text-xs text-foreground/55">{options.find((o) => o.value === value)?.label ?? (custom ? `Egen farge ${custom}` : "")}</p>
    </fieldset>
  );
}

/**
 * Brings an element into view inside the panel only. scrollIntoView would also scroll the page around
 * the editor, which then hides its own top.
 */
export function scrollIntoPanel(el: HTMLElement, block: "center" | "nearest" = "center") {
  let box = el.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box || box === document.documentElement || box === document.body) return el.scrollIntoView({ behavior: "smooth", block });
  const boxRect = box.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const inView = rect.top >= boxRect.top && rect.bottom <= boxRect.bottom;
  if (block === "nearest" && inView) return;
  const offset = rect.top - boxRect.top - (block === "center" ? (box.clientHeight - rect.height) / 2 : 16);
  box.scrollBy({ top: offset, behavior: "smooth" });
}

/** A row of choices that is kept by the caller (the builder) */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; /** Missing: none of them is chosen */ value?: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex rounded-full bg-secondary p-0.5 text-xs">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn("h-7 flex-1 rounded-full font-medium transition-colors", value === o.value ? "bg-card shadow-sm" : "text-foreground/60 hover:text-foreground")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
