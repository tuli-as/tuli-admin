"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "@/components/admin/Link";
import { ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { saveProduct, type ProductFormState } from "./actions";
import ImageManager from "@/components/admin/ImageManager";
import { VAT_RATE_LABELS, VAT_RATES } from "@/lib/vat";

export interface ProductFormValues {
  id?: number;
  name: string;
  slug: string;
  brandSlug: string;
  categorySlug: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  inStock: boolean;
  /** Packed weight in grams and size in cm, for the shipping (empty = not entered) */
  weight: string;
  length: string;
  width: string;
  height: string;
  published: boolean;
  featured: boolean;
  vatRate: number;
  shortDescription: string;
  description: string;
  ingredients: string;
  howToUse: string;
  images: string[];
  variants: VariantValues[];
  // How it is shown in the shop (Ryan 2026-11-26)
  tagline: string;
  badge: string[];
  facts: { label: string; value: string }[];
  color: string;
  inkColor: string;
  /** In the showcase on the home page (Produktutstilling) */
  showcase: boolean;
}

export interface VariantValues {
  id?: number;
  name: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  inStock: boolean;
  /** Its own weight in grams; empty = the product's */
  weight?: string;
}

interface Option {
  slug: string;
  name: string;
}

interface Props {
  initial: ProductFormValues;
  brands: Option[];
  categories: (Option & { parentCategory: string })[];
  justCreated?: boolean;
  /** «Ingredienser» and «Slik bruker du produktet», or neutral ones (productFieldLabels in words.ts) */
  fieldLabels?: { ingredients: string; howToUse: string };
}

const inputClass =
  "h-10 w-full rounded-xl border bg-background px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const textareaClass =
  "w-full rounded-xl border bg-background px-3 py-2 text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring";

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function Card({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("glass-kort rounded-[22px] p-5", className)}>
      <h2 className="font-serif text-2xl leading-tight">{title}</h2>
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

function Toggle({ name, defaultChecked, label, hint }: { name: string; defaultChecked: boolean; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-foreground/65">{hint}</span>
      </span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span
        aria-hidden
        className="relative mt-1 h-6 w-11 shrink-0 rounded-full bg-border transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
      />
    </label>
  );
}

export default function ProductForm({ initial, brands, categories, justCreated, fieldLabels = { ingredients: "Ingredienser", howToUse: "Slik bruker du produktet" } }: Props) {
  const [dirty, setDirty] = useState(false);
  // Save, then give feedback (new products redirect to their edit page instead)
  const [, formAction, pending] = useActionState<ProductFormState, FormData>(async (prev, formData) => {
    const result = await saveProduct(prev, formData);
    if (result.saved) {
      toast.success("Endringene er lagret");
      setDirty(false);
    }
    if (result.error) toast.error(result.error);
    return result;
  }, {});
  const [name, setName] = useState(initial.name);
  const [stock, setStock] = useState(initial.stock);
  const [variants, setVariants] = useState<VariantValues[]>(initial.variants);
  const [images, setImages] = useState<string[]>(initial.images);
  const isNew = !initial.id;
  // The web address is made from the name for new products and kept as is afterwards,
  // so links that are already shared keep working
  const slug = isNew ? slugify(name) : initial.slug;
  const hasVariants = variants.length > 0;

  useEffect(() => {
    // An id, so the message shows once even when the effect runs twice
    if (justCreated) toast.success("Produktet er opprettet", { id: "produkt-opprettet" });
  }, [justCreated]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const updateVariant = (i: number, patch: Partial<VariantValues>) => {
    setDirty(true);
    setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  };

  const groups = [...new Set(categories.map((c) => c.parentCategory || "Egne faner"))];

  return (
    <form action={formAction} onChange={() => setDirty(true)}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="variants" value={JSON.stringify(variants)} />
      <input type="hidden" name="images" value={images.join("\n")} />
      <input type="hidden" name="slug" value={slug} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main column */}
        <div className="space-y-5">
          <Card title="Produkt">
            <Field label="Navn" htmlFor="name">
              <input
                id="name"
                name="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Kort beskrivelse" htmlFor="shortDescription" hint="Vises under navnet på produktsiden og i Google.">
              <textarea id="shortDescription" name="shortDescription" rows={2} defaultValue={initial.shortDescription} className={textareaClass} />
            </Field>
          </Card>

          <Card title="Bilder" description="Det første bildet er hovedbildet. Dra for å endre rekkefølgen.">
            <ImageManager
              images={images}
              namePrefix={slug}
              onChange={(next) => {
                setImages(next);
                setDirty(true);
              }}
            />
          </Card>

          {hasVariants && (
            <Card title="Varianter" description="Pris og lager per variant, f.eks. farge eller størrelse. Bruk komma for øre. Uten pris vises den som «På forespørsel» og kan ikke kjøpes.">
              <ul className="space-y-3">
                {variants.map((v, i) => (
                  <li key={v.id ?? `ny-${i}`} className="rounded-xl border bg-background p-4">
                    <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] sm:items-end">
                      <Field label="Navn" htmlFor={`v-name-${i}`}>
                        <input id={`v-name-${i}`} value={v.name} onChange={(e) => updateVariant(i, { name: e.target.value })} className={inputClass} />
                      </Field>
                      <Field label="Pris (kr)" htmlFor={`v-price-${i}`}>
                        <input id={`v-price-${i}`} inputMode="decimal" placeholder="På forespørsel" value={v.price} onChange={(e) => updateVariant(i, { price: e.target.value })} className={inputClass} />
                      </Field>
                      <Field label="Førpris" htmlFor={`v-compare-${i}`}>
                        <input id={`v-compare-${i}`} inputMode="decimal" value={v.compareAtPrice} onChange={(e) => updateVariant(i, { compareAtPrice: e.target.value })} className={inputClass} />
                      </Field>
                      <Field label="Lager" htmlFor={`v-stock-${i}`}>
                        <input
                          id={`v-stock-${i}`}
                          inputMode="numeric"
                          placeholder="–"
                          value={v.stock}
                          onChange={(e) => updateVariant(i, { stock: e.target.value.replace(/\D/g, "") })}
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Vekt (g)" htmlFor={`v-weight-${i}`}>
                        <input
                          id={`v-weight-${i}`}
                          inputMode="numeric"
                          placeholder={initial.weight || "–"}
                          value={v.weight ?? ""}
                          onChange={(e) => updateVariant(i, { weight: e.target.value.replace(/\D/g, "") })}
                          className={inputClass}
                        />
                      </Field>
                      <button
                        type="button"
                        onClick={() => {
                          setDirty(true);
                          setVariants((vs) => vs.filter((_, j) => j !== i));
                        }}
                        aria-label={`Fjern varianten ${v.name || i + 1}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border text-foreground/60 hover:bg-secondary hover:text-foreground"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {!v.stock.trim() && (
                      <label className="mt-3 flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={v.inStock} onChange={(e) => updateVariant(i, { inStock: e.target.checked })} className="h-4 w-4 accent-[var(--primary)]" />
                        På lager
                      </label>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setDirty(true);
                  setVariants((vs) => [...vs, { name: "", price: vs[0]?.price ?? "", compareAtPrice: "", stock: "", inStock: true }]);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                <Plus className="h-4 w-4" /> Legg til variant
              </button>
            </Card>
          )}

          <LooksCard initial={initial} onChange={() => setDirty(true)} />

          <Card title="Produktinformasjon">
            <Field label="Beskrivelse" htmlFor="description">
              <textarea id="description" name="description" rows={8} defaultValue={initial.description} className={textareaClass} />
            </Field>
            <Field label={fieldLabels.ingredients} htmlFor="ingredients">
              <textarea id="ingredients" name="ingredients" rows={4} defaultValue={initial.ingredients} className={textareaClass} />
            </Field>
            <Field label={fieldLabels.howToUse} htmlFor="howToUse">
              <textarea id="howToUse" name="howToUse" rows={3} defaultValue={initial.howToUse} className={textareaClass} />
            </Field>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-5 lg:sticky lg:top-6">
          <Card title="Status">
            <Toggle name="published" defaultChecked={initial.published} label="Vis i nettbutikken" hint="Skjulte produkter vises ikke for kunder." />
            <Toggle name="showcase" defaultChecked={initial.showcase} label="Vis i utstillingen på forsiden" hint="Når forsiden har seksjonen «Produktutstilling»." />
            <Toggle
              name="featured"
              defaultChecked={initial.featured}
              label="Bestselger"
              hint="Får «Bestselger»-merke og vises under filteret Bestselgere. Det som selger mest, får det også av seg selv."
            />
          </Card>

          {!hasVariants && (
            <Card title="Pris og lager">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pris (kr)" htmlFor="price">
                  <input id="price" name="price" inputMode="decimal" required defaultValue={initial.price} className={inputClass} />
                </Field>
                <Field label="Førpris (kr)" htmlFor="compareAtPrice">
                  <input id="compareAtPrice" name="compareAtPrice" inputMode="decimal" defaultValue={initial.compareAtPrice} className={inputClass} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-muted-foreground">Fyll inn førpris for å vise produktet som tilbud.</p>
              <Field label="Lagerantall" htmlFor="stock" hint="Tomt = lager telles ikke.">
                <input
                  id="stock"
                  name="stock"
                  inputMode="numeric"
                  value={stock}
                  onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
                  className={inputClass}
                />
              </Field>
              {stock.trim() ? (
                <p className={cn("rounded-xl px-3 py-2 text-sm", Number(stock) > 0 ? "bg-secondary" : "bg-danger-soft text-danger")}>
                  {Number(stock) > 0 ? "Vises som på lager." : "Vises som utsolgt."}
                </p>
              ) : (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="inStock" defaultChecked={initial.inStock} className="h-4 w-4 accent-[var(--primary)]" />
                  På lager
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  setDirty(true);
                  setVariants([{ name: "", price: "", compareAtPrice: "", stock: "", inStock: true, weight: "" }]);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                <Plus className="h-4 w-4" /> Bruk varianter (farger, størrelser)
              </button>
            </Card>
          )}

          {/* For the right shipping price and label (Ryan 2026-11-29): one default weight for every
              parcel gave charges afterwards */}
          <Card title="Frakt" description="Vekten og størrelsen pakket, slik transportøren måler den. Da blir fraktprisen og etiketten riktig, og dere slipper tillegg i etterkant.">
            <Field label="Vekt pakket (gram)" htmlFor="weight" hint={hasVariants ? "Gjelder variantene som ikke har sin egen vekt." : "F.eks. 350 for en krukke på 250 g med emballasje."}>
              <input id="weight" name="weight" inputMode="numeric" defaultValue={initial.weight} onChange={() => setDirty(true)} className={inputClass} />
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Størrelse pakket (cm, valgfritt)</legend>
              <div className="grid grid-cols-3 gap-2">
                {(["length", "width", "height"] as const).map((k) => (
                  <input
                    key={k}
                    name={k}
                    inputMode="numeric"
                    aria-label={k === "length" ? "Lengde i cm" : k === "width" ? "Bredde i cm" : "Høyde i cm"}
                    placeholder={k === "length" ? "Lengde" : k === "width" ? "Bredde" : "Høyde"}
                    defaultValue={initial[k]}
                    onChange={() => setDirty(true)}
                    className={inputClass}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Brukes når pakken bare har denne varen. Tomt = standardstørrelsen.</p>
            </fieldset>
          </Card>

          <Card title="Organisering">
            <Field label="Merke" htmlFor="brandSlug">
              <select id="brandSlug" name="brandSlug" defaultValue={initial.brandSlug} className={inputClass}>
                <option value="">Ingen</option>
                {brands.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kategori" htmlFor="categorySlug">
              <select id="categorySlug" name="categorySlug" defaultValue={initial.categorySlug} className={inputClass}>
                <option value="">Ingen</option>
                {groups.map((group) => (
                  <optgroup key={group} label={group}>
                    {categories
                      .filter((c) => (c.parentCategory || "Egne faner") === group)
                      .map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label="MVA-sats" htmlFor="vatRate" hint="Mat og drikke har 15 %. De fleste andre varer har 25 %.">
              <select id="vatRate" name="vatRate" defaultValue={String(initial.vatRate)} className={inputClass}>
                {VAT_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {VAT_RATE_LABELS[rate]}
                  </option>
                ))}
              </select>
            </Field>
          </Card>
        </div>
      </div>

      {/* Save bar: sticks to the bottom of the page sheet while scrolling (the admin frame is fixed) */}
      <div className="sticky bottom-[var(--admin-faner)] z-20 -mx-4 mt-8 border-t md:-mx-8 lg:-bottom-10 lg:-mb-10 bg-card/95 backdrop-blur">
        <div className="flex items-center gap-3 px-4 py-3 md:px-8">
          <p className="min-w-0 flex-1 truncate text-sm text-foreground/70" aria-live="polite">
            {pending ? "Lagrer …" : dirty ? "Du har ulagrede endringer" : isNew ? "Nytt produkt" : "Alt er lagret"}
          </p>
          {!isNew && (
            <Link
              href={`/produkter/${initial.slug}`}
              target="_blank"
              className="hidden items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground sm:inline-flex"
            >
              <ExternalLink className="h-4 w-4" /> Se i butikken
            </Link>
          )}
          <Button type="submit" disabled={pending} className="rounded-full px-6">
            {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isNew ? "Opprett produkt" : "Lagre"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/**
 * How the product is shown in the shop (Ryan 2026-11-26): a line under the name, a sticker on the
 * picture, facts by the name (Smak, Passer til …) and its colours. The colours and the sticker show when
 * the shop shows colours (Nettside → Butikken).
 */
function LooksCard({ initial, onChange }: { initial: ProductFormValues; onChange: () => void }) {
  const [facts, setFacts] = useState(initial.facts.length ? initial.facts : [{ label: "", value: "" }]);
  const [color, setColor] = useState(initial.color);
  const [ink, setInk] = useState(initial.inkColor);
  const setFact = (i: number, patch: Partial<{ label: string; value: string }>) => {
    onChange();
    setFacts((list) => list.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  };
  return (
    // Optional, so closed until it has something in it: a new product is name, picture and price (simulering 2026-11-28)
    <details open={Boolean(initial.tagline || initial.badge.length || initial.color || initial.facts.length)} className="glass-kort rounded-[22px] group p-5">
      <summary className="cursor-pointer list-none">
        <span className="font-serif text-2xl leading-tight">Utseende i nettbutikken</span>
        <span className="mt-1 block text-sm text-foreground/65">Valgfritt. Undertittel, egenskaper, klistremerke og farger.</span>
      </summary>
      <div className="mt-4 space-y-4">
      <input type="hidden" name="facts" value={JSON.stringify(facts.filter((f) => f.label.trim() && f.value.trim()))} />
      <Field label="Undertittel" htmlFor="tagline" hint="En kort linje under navnet, for eksempel «Laget for hånd i Norge.»">
        <input id="tagline" name="tagline" defaultValue={initial.tagline} maxLength={160} onChange={onChange} className={inputClass} />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium">Egenskaper</span>
        <p className="mb-2 text-xs text-foreground/60">Korte par ved navnet, for eksempel «Materiale» og «100 % ull».</p>
        <ul className="space-y-2">
          {facts.map((f, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2">
              <input value={f.label} onChange={(e) => setFact(i, { label: e.target.value })} maxLength={40} placeholder="Materiale" aria-label={`Navn på egenskap ${i + 1}`} className={inputClass} />
              <input value={f.value} onChange={(e) => setFact(i, { value: e.target.value })} maxLength={300} placeholder="100 % ull" aria-label={`Egenskap ${i + 1}`} className={inputClass} />
              <button
                type="button"
                onClick={() => {
                  onChange();
                  setFacts((list) => list.filter((_, j) => j !== i));
                }}
                aria-label={`Fjern egenskap ${i + 1}`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border text-foreground/60 hover:bg-secondary hover:text-foreground"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        {facts.length < 8 && (
          <button type="button" onClick={() => setFacts((list) => [...list, { label: "", value: "" }])} className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4">
            <Plus className="h-4 w-4" /> Legg til egenskap
          </button>
        )}
      </div>
      <Field label="Klistremerke på bildet" htmlFor="badge" hint="Ett til tre korte ord, ett per linje, for eksempel «Nyhet» eller «Håndlaget».">
        <textarea id="badge" name="badge" rows={2} defaultValue={initial.badge.join("\n")} onChange={onChange} className={textareaClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Farge bak bildet" htmlFor="color">
          <span className="flex items-center gap-2">
            <input type="color" value={color} onChange={(e) => (onChange(), setColor(e.target.value))} aria-label="Velg farge bak bildet" className="h-10 w-12 cursor-pointer rounded-lg border bg-background p-1" />
            <input id="color" name="color" value={color} onChange={(e) => (onChange(), setColor(e.target.value))} maxLength={7} className={inputClass} />
          </span>
        </Field>
        <Field label="Mørk farge" htmlFor="inkColor" hint="Klistremerket og knappen.">
          <span className="flex items-center gap-2">
            <input type="color" value={ink} onChange={(e) => (onChange(), setInk(e.target.value))} aria-label="Velg mørk farge" className="h-10 w-12 cursor-pointer rounded-lg border bg-background p-1" />
            <input id="inkColor" name="inkColor" value={ink} onChange={(e) => (onChange(), setInk(e.target.value))} maxLength={7} className={inputClass} />
          </span>
        </Field>
      </div>
      </div>
    </details>
  );
}
