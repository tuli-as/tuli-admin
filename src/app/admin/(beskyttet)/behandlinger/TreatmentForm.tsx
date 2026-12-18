"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImageManager from "@/components/admin/ImageManager";
import { saveTreatment } from "./actions";
import type { ServiceForm, Words } from "@/lib/tenant/words";

const inputClass =
  "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const textareaClass =
  "w-full rounded-xl border bg-background px-4 py-3 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

export interface PriceRow {
  label: string;
  price: string;
  from: boolean;
  suffix: string;
}
export interface PriceGroupRow {
  title: string;
  items: PriceRow[];
}
export interface SectionRow {
  title: string;
  text: string;
  bullets: string;
}

export interface TreatmentFormValues {
  id?: number;
  slug?: string;
  name: string;
  categorySlug: string;
  description: string;
  duration: string;
  note: string;
  image: string;
  published: boolean;
  prices: PriceGroupRow[];
  lead: string;
  anesthesia: string;
  sessions: string;
  downtime: string;
  benefits: string;
  suitableFor: string;
  sections: SectionRow[];
}

const emptyRow = (): PriceRow => ({ label: "", price: "", from: false, suffix: "" });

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
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function move<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const next = [...list];
  const target = index + direction;
  if (target < 0 || target >= next.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export default function TreatmentForm({
  initial,
  categories,
  words: w,
  form,
}: {
  initial: TreatmentFormValues;
  categories: { slug: string; name: string }[];
  /** The industry's words (src/lib/tenant/words.ts) */
  words: Words;
  /** The clinic's fields or not, and the examples (serviceFormFor) */
  form: ServiceForm;
}) {
  const [state, action, pending] = useActionState(saveTreatment, {});
  const [images, setImages] = useState(initial.image ? [initial.image] : []);
  const [prices, setPrices] = useState<PriceGroupRow[]>(initial.prices.length ? initial.prices : [{ title: "", items: [emptyRow()] }]);
  const [sections, setSections] = useState<SectionRow[]>(initial.sections);
  // Without categories the form starts with a new one, so the first treatment can be saved at once
  const [category, setCategory] = useState(initial.categorySlug || (categories.length ? "" : "__ny"));

  const updateGroup = (gi: number, patch: Partial<PriceGroupRow>) =>
    setPrices((gs) => gs.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const updateRow = (gi: number, ri: number, patch: Partial<PriceRow>) =>
    setPrices((gs) => gs.map((g, i) => (i === gi ? { ...g, items: g.items.map((r, j) => (j === ri ? { ...r, ...patch } : r)) } : g)));
  const updateSection = (si: number, patch: Partial<SectionRow>) =>
    setSections((ss) => ss.map((s, i) => (i === si ? { ...s, ...patch } : s)));

  return (
    <form
      action={action}
      // Sent by hand, so React does not empty the fields when the answer is an error (simulering 2026-12-01: a
      // wrong price emptied the name, the new category and the short text). Saving goes on to the list.
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-5"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="image" value={images[0] ?? ""} />
      <input type="hidden" name="prices" value={JSON.stringify(prices)} />
      <input type="hidden" name="sections" value={JSON.stringify(sections)} />

      <Card title={w.Service}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Navn" htmlFor="name">
            <input id="name" name="name" required maxLength={120} defaultValue={initial.name} className={inputClass} />
          </Field>
          <Field label="Kategori" htmlFor="categorySlug">
            <select id="categorySlug" name="categorySlug" required value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              <option value="">Velg kategori …</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
              <option value="__ny">+ Ny kategori …</option>
            </select>
            {category === "__ny" && (
              <input
                name="newCategory"
                required
                maxLength={80}
                aria-label="Navn på den nye kategorien"
                placeholder={`Navn på kategorien, f.eks. ${form.categoryExample}`}
                className={`${inputClass} mt-2`}
              />
            )}
          </Field>
        </div>
        <Field label={`Kort tekst i listen over ${w.services}`} htmlFor="description" hint="Én til to setninger.">
          <textarea id="description" name="description" rows={2} maxLength={400} defaultValue={initial.description} className={textareaClass} />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Bilde (valgfritt)</p>
          <ImageManager images={images} onChange={setImages} namePrefix={initial.slug || "behandling"} max={1} />
          <p className="text-xs text-muted-foreground">Vises øverst på siden for {w.theService} og på kampanjekort.</p>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="published" defaultChecked={initial.published} className="h-4 w-4 accent-primary" />
          Vis {w.theService} på nettsiden
        </label>
        {initial.slug && <p className="text-xs text-muted-foreground">Adresse: /behandlinger/{initial.slug}</p>}
      </Card>

      <Card title="Priser" description="Del gjerne opp i grupper, f.eks. «Klassisk» og «Lengre varighet». Prisene er i hele kroner.">
        {prices.map((group, gi) => (
          <div key={gi} className="rounded-xl border bg-background p-3 md:p-4">
            <div className="flex items-center gap-2">
              <input
                value={group.title}
                onChange={(e) => updateGroup(gi, { title: e.target.value })}
                placeholder="Gruppenavn (valgfritt)"
                aria-label="Gruppenavn"
                className="h-10 flex-1 rounded-lg border bg-card px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {prices.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPrices((gs) => gs.filter((_, i) => i !== gi))}
                  className="rounded-full p-2 text-foreground/50 hover:bg-secondary hover:text-danger"
                  aria-label="Fjern gruppen"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {group.items.map((row, ri) => (
                <div key={ri} className="grid grid-cols-[1fr_6.5rem_auto] items-center gap-2 sm:grid-cols-[1fr_7rem_8rem_auto_auto]">
                  <input
                    value={row.label}
                    onChange={(e) => updateRow(gi, ri, { label: e.target.value })}
                    placeholder={w.priceExample}
                    aria-label="Hva prisen gjelder"
                    className="h-10 rounded-lg border bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="relative">
                    <input
                      value={row.price}
                      onChange={(e) => updateRow(gi, ri, { price: e.target.value })}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label="Pris i kroner"
                      className="h-10 w-full rounded-lg border bg-card pl-3 pr-8 text-right text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-foreground/50">kr</span>
                  </div>
                  <input
                    value={row.suffix}
                    onChange={(e) => updateRow(gi, ri, { suffix: e.target.value })}
                    placeholder={`per ${w.service}`}
                    aria-label="Tekst etter prisen (valgfritt)"
                    className="col-span-2 h-10 rounded-lg border bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:col-span-1"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-foreground/70">
                    <input type="checkbox" checked={row.from} onChange={(e) => updateRow(gi, ri, { from: e.target.checked })} className="accent-primary" />
                    fra
                  </label>
                  <button
                    type="button"
                    onClick={() => updateGroup(gi, { items: group.items.filter((_, j) => j !== ri) })}
                    className="justify-self-end rounded-full p-2 text-foreground/50 hover:bg-secondary hover:text-danger"
                    aria-label="Fjern raden"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => updateGroup(gi, { items: [...group.items, emptyRow()] })}
              className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary hover:underline underline-offset-4"
            >
              <Plus className="h-4 w-4" /> Legg til pris
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setPrices((gs) => [...gs, { title: "", items: [emptyRow()] }])}
          className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground"
        >
          <Plus className="h-4 w-4" /> Ny prisgruppe
        </button>
        <Field label="Liten tekst under prisene (valgfritt)" htmlFor="note" hint={`F.eks. «${form.noteExample}»`}>
          <input id="note" name="note" maxLength={300} defaultValue={initial.note} className={inputClass} />
        </Field>
      </Card>

      <Card title="Fakta" description="Vises som små bokser øverst på siden. Tomme felt vises ikke.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Varighet" htmlFor="duration">
            <input id="duration" name="duration" maxLength={60} defaultValue={initial.duration} placeholder="15–30 min" className={inputClass} />
          </Field>
          {form.clinicFields ? (
            <>
              <Field label="Bedøvelse" htmlFor="anesthesia">
                <input id="anesthesia" name="anesthesia" maxLength={200} defaultValue={initial.anesthesia} className={inputClass} />
              </Field>
              <Field label={`Antall ${w.services}`} htmlFor="sessions">
                <input id="sessions" name="sessions" maxLength={200} defaultValue={initial.sessions} className={inputClass} />
              </Field>
              <Field label="Nedetid" htmlFor="downtime">
                <input id="downtime" name="downtime" maxLength={200} defaultValue={initial.downtime} className={inputClass} />
              </Field>
            </>
          ) : (
            <>
              {/* Not asked outside clinics, but what is saved already is kept */}
              <input type="hidden" name="anesthesia" value={initial.anesthesia} />
              <input type="hidden" name="sessions" value={initial.sessions} />
              <input type="hidden" name="downtime" value={initial.downtime} />
            </>
          )}
        </div>
      </Card>

      <Card title="Innhold på siden">
        <Field label="Ingress" htmlFor="lead" hint="Teksten under tittelen. Tom = den korte teksten fra listen.">
          <textarea id="lead" name="lead" rows={3} maxLength={600} defaultValue={initial.lead} className={textareaClass} />
        </Field>
        <Field label={`«${w.theService.charAt(0).toUpperCase() + w.theService.slice(1)} kan gi» (valgfritt)`} htmlFor="benefits" hint="Én fordel per linje.">
          <textarea id="benefits" name="benefits" rows={4} defaultValue={initial.benefits} className={textareaClass} />
        </Field>
        <Field label={`Hvem passer ${w.theService} for? (valgfritt)`} htmlFor="suitableFor">
          <input id="suitableFor" name="suitableFor" maxLength={400} defaultValue={initial.suitableFor} className={inputClass} />
        </Field>

        <div className="space-y-3">
          <p className="text-sm font-medium">Seksjoner</p>
          <p className="text-xs text-muted-foreground">
            {form.clinicFields && "«Før behandling», «Under behandling» og «Etter behandling» vises som steg, og «Resultat» som en egen boks. "}
            Tom linje i teksten gir nytt avsnitt.
          </p>
          <datalist id="section-titles">
            {form.sectionTitles.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          {sections.map((section, si) => (
            <div key={si} className="rounded-xl border bg-background p-3 md:p-4">
              <div className="flex items-center gap-2">
                <input
                  value={section.title}
                  onChange={(e) => updateSection(si, { title: e.target.value })}
                  list="section-titles"
                  placeholder="Overskrift"
                  aria-label="Overskrift"
                  className="h-10 flex-1 rounded-lg border bg-card px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button type="button" onClick={() => setSections((ss) => move(ss, si, -1))} disabled={si === 0} className="rounded-full p-2 text-foreground/60 hover:bg-secondary disabled:opacity-25" aria-label="Flytt opp">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setSections((ss) => move(ss, si, 1))} disabled={si === sections.length - 1} className="rounded-full p-2 text-foreground/60 hover:bg-secondary disabled:opacity-25" aria-label="Flytt ned">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setSections((ss) => ss.filter((_, i) => i !== si))} className="rounded-full p-2 text-foreground/50 hover:bg-secondary hover:text-danger" aria-label="Fjern seksjonen">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                value={section.text}
                onChange={(e) => updateSection(si, { text: e.target.value })}
                rows={4}
                placeholder="Tekst"
                aria-label="Tekst"
                className={`mt-2 ${textareaClass}`}
              />
              <textarea
                value={section.bullets}
                onChange={(e) => updateSection(si, { bullets: e.target.value })}
                rows={2}
                placeholder="Punktliste (valgfritt), ett punkt per linje"
                aria-label="Punktliste"
                className={`mt-2 ${textareaClass}`}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => setSections((ss) => [...ss, { title: "", text: "", bullets: "" }])}
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline underline-offset-4"
          >
            <Plus className="h-4 w-4" /> Ny seksjon
          </button>
        </div>
      </Card>

      {/* The error sits by the floating button, where the eye is after the tap (it was at the bottom of the page) */}
      <div className="sticky bottom-[calc(var(--admin-faner)+1rem)] z-10 flex flex-wrap items-center justify-end gap-3">
        {state.error && (
          <p role="alert" className="max-w-md rounded-xl border border-danger/30 bg-danger-soft px-4 py-2.5 text-sm text-danger shadow-lg">
            {state.error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="rounded-full px-8 shadow-lg">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Lagre {w.service}
        </Button>
      </div>
    </form>
  );
}
