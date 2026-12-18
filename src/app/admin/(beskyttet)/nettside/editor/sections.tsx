"use client";

import Link from "@/components/admin/Link";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { BLOCKS, BLOCK_TYPES } from "@/lib/tenant/site-design";
import type { BlockType, SiteBlock, SiteLink } from "@/lib/tenant/types";
import ImageManager from "@/components/admin/ImageManager";
import { inputClass } from "@/components/admin/form-styles";
import { Field, ItemList, LinkPicker, Segmented, SurfacePicker } from "./controls";
import { ElementFields } from "./elements";
import UnsplashPicker from "./UnsplashPicker";

// The parts of the website builder that are about one section (Ryan 2026-11-22): its settings, and the
// list of sections to add. Used by the builder (Builder.tsx) and by the form on small screens.

const GROUPS = [
  { id: "innhold", title: "Innhold", text: "Skriv det selv. Legg til så mange dere vil." },
  { id: "funksjon", title: "Fra funksjonene deres", text: "Viser det dere har lagt inn, og oppdaterer seg selv." },
  { id: "nettsiden", title: "Fra nettsiden", text: "Faste deler av nettsiden." },
] as const;

/** A new section of this kind: its own id, and something to write in where it has a list */
export function newBlock(type: BlockType, taken: SiteBlock[]): SiteBlock {
  let n = 1;
  while (taken.some((b) => b.id === `${type}-${n}`)) n++;
  const id = BLOCKS[type].single ? type : `${type}-${n}`;
  const items = type === "punkter" || type === "faq" || type === "omtaler" ? { items: [{ title: "", text: "" }, { title: "", text: "" }, { title: "", text: "" }] } : {};
  // «Kolonner» starts split in two: a text beside a picture
  const split: Partial<SiteBlock> =
    type === "kolonner"
      ? {
          columns: 2,
          elements: [
            { id: `${id}-tekst`, kind: "tekst", text: "" },
            { id: `${id}-bilde`, kind: "bilde", src: "" },
          ],
        }
      : {};
  return { id, type, on: true, ...items, ...split };
}

/** «Legg til seksjon»: the kinds there are, the ones the business cannot have now greyed */
export function AddSectionDialog({
  open,
  onOpenChange,
  blocks,
  available,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blocks: SiteBlock[];
  available: BlockType[];
  onAdd: (type: BlockType) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>Legg til seksjon</DialogTitle>
        <DialogDescription>Velg hva som skal stå her. Alt kan endres og flyttes etterpå.</DialogDescription>
        {GROUPS.map((group) => (
          <section key={group.id}>
            <h3 className="text-sm font-semibold">{group.title}</h3>
            <p className="mb-2 text-xs text-foreground/60">{group.text}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {BLOCK_TYPES.filter((type) => BLOCKS[type].group === group.id).map((type) => {
                const kind = BLOCKS[type];
                const there = Boolean(kind.single) && blocks.some((b) => b.type === type);
                const off = !available.includes(type);
                return (
                  <li key={type}>
                    <button
                      type="button"
                      onClick={() => onAdd(type)}
                      disabled={there || off}
                      className="h-full w-full rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-border"
                    >
                      <span className="block text-sm font-medium">{kind.label}</span>
                      <span className="mt-0.5 block text-xs text-foreground/65">{kind.text}</span>
                      {there && <span className="mt-1 block text-xs font-medium text-ok">Er på siden</span>}
                      {off && !there && <span className="mt-1 block text-xs font-medium text-warn">Slå på funksjonen under Oversikt først</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}

/** The other layouts a kind has (SiteBlock.layout, Ryan 2026-11-26), with what they are called */
const LAYOUT_OPTIONS: Partial<Record<BlockType, { value: NonNullable<SiteBlock["layout"]>; label: string }[]>> = {
  omtaler: [{ value: "rull", label: "Ruller av seg selv" }],
  tekst: [
    { value: "side", label: "Ved siden av" },
    { value: "ingress", label: "Ingress" },
  ],
  kontakt: [
    { value: "kort", label: "Mørkt kort" },
    { value: "kart", label: "Med kart" },
  ],
  galleri: [{ value: "karusell", label: "Rad man blar i" }],
};

/** One section's settings: what it shows, its texts, pictures, button and background */
export function BlockFields({
  b,
  set,
  remove,
  available,
  links,
  unsplash,
  themeColor,
  rolig = false,
  inlineTexts = false,
  onAddElement,
}: {
  b: SiteBlock;
  set: (patch: Partial<SiteBlock>) => void;
  remove: () => void;
  available: BlockType[];
  links: SiteLink[];
  unsplash: boolean;
  themeColor: string;
  /** The layout is «Rolig», which draws «Tett på seksjonen over» */
  rolig?: boolean;
  /** The texts are written on the page itself (the builder): no fields for them here */
  inlineTexts?: boolean;
  /** «Legg til tekst, bilde, kort, video eller knapp» (the builder's own dialog) */
  onAddElement?: () => void;
}) {
  const kind = BLOCKS[b.type];
  const off = !available.includes(b.type);
  return (
    <div className="space-y-4">
      {off && <p className="rounded-lg bg-warn-soft px-2.5 py-2 text-xs text-warn">Funksjonen er slått av, så seksjonen vises ikke. Den er tilbake når funksjonen slås på igjen.</p>}
      {!b.on && <p className="rounded-lg bg-secondary px-2.5 py-2 text-xs text-foreground/70">Seksjonen er skjult for besøkende.</p>}
      {kind.group === "funksjon" && kind.admin && (
        <p className="text-xs text-foreground/65">
          {kind.text} Innholdet endrer dere under{" "}
          <Link href={kind.admin.href} className="font-medium text-primary underline">
            {kind.admin.label}
          </Link>
          .
        </p>
      )}
      {b.type === "om-oss" && <p className="text-xs text-foreground/65">Overskriften og teksten skriver dere rett i siden. Punktene ved siden av finner dere under «Om oss».</p>}
      {b.type === "kontakt" && <p className="text-xs text-foreground/65">Adresse, telefon og åpningstider endrer dere under «Kontakt».</p>}
      {b.type === "snarveier" && <p className="text-xs text-foreground/65">{kind.text}</p>}
      {inlineTexts && (kind.fields.includes("title") || kind.fields.includes("items")) && <p className="text-xs text-foreground/65">Tekstene skriver dere rett i siden: trykk på dem.</p>}

      {kind.fields.includes("title") && (
        <Field label="Liten tekst over overskriften" hint="Valgfritt. Står med store bokstaver.">
          <input value={b.eyebrow ?? ""} onChange={(e) => set({ eyebrow: e.target.value || undefined })} maxLength={80} placeholder="For eksempel «Om oss»" className={cn(inputClass, "h-9 text-sm")} />
        </Field>
      )}
      {LAYOUT_OPTIONS[b.type] && (
        <Segmented
          label="Oppsett"
          value={b.layout ?? "vanlig"}
          onChange={(v) => set({ layout: v === "vanlig" ? undefined : (v as SiteBlock["layout"]) })}
          options={[{ value: "vanlig", label: "Vanlig" }, ...LAYOUT_OPTIONS[b.type]!]}
        />
      )}
      {!inlineTexts && kind.fields.includes("title") && (
        <Field label="Overskrift" hint={kind.group === "funksjon" ? "Tom = standardteksten." : undefined}>
          <input value={b.title ?? ""} onChange={(e) => set({ title: e.target.value })} maxLength={120} className={cn(inputClass, "h-9 text-sm")} />
        </Field>
      )}
      {!inlineTexts && kind.fields.includes("text") && (
        <Field label="Tekst" hint={kind.group === "innhold" ? "En tom linje mellom avsnittene." : undefined}>
          <textarea value={b.text ?? ""} onChange={(e) => set({ text: e.target.value })} rows={kind.group === "innhold" ? 5 : 2} maxLength={3000} className={cn(inputClass, "h-auto py-2 text-sm")} />
        </Field>
      )}
      {kind.fields.includes("image") && (
        <div className="space-y-1.5">
          <span className="block text-sm font-medium">Bilde</span>
          <ImageManager images={b.image ? [b.image] : []} onChange={(images) => set({ image: images[0], imageCredit: undefined })} namePrefix="nettside/seksjon" max={1} />
          {unsplash && <UnsplashPicker onPick={(url, credit) => set({ image: url, imageCredit: credit })} />}
          {b.imageCredit && b.image && <p className="text-xs text-foreground/60">Foto: {b.imageCredit.name} / Unsplash</p>}
          <div role="group" aria-label="Bildet står" className="flex rounded-full bg-secondary p-0.5 text-xs">
            {(["venstre", "hoyre"] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => set({ imageSide: side })}
                aria-pressed={(b.imageSide ?? "venstre") === side}
                className={cn("h-7 flex-1 rounded-full font-medium", (b.imageSide ?? "venstre") === side ? "bg-card shadow-sm" : "text-foreground/60")}
              >
                Bildet til {side === "venstre" ? "venstre" : "høyre"}
              </button>
            ))}
          </div>
          {b.image && (
            <>
              <Segmented
                label="Formen"
                value={b.imageShape ?? "liggende"}
                onChange={(v) => set({ imageShape: v === "staende" || v === "bue" ? v : undefined })}
                options={[
                  { value: "liggende", label: "Liggende" },
                  { value: "staende", label: "Stående" },
                  { value: "bue", label: "Bue" },
                ]}
              />
              {b.type === "tekst-bilde" && (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={b.imageSize === "stor"} onChange={(e) => set({ imageSize: e.target.checked ? "stor" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                  Stort bilde og smal tekst
                </label>
              )}
              {/* A second, smaller picture over its corner (Ryan 2026-11-26) */}
              <span className="block pt-1 text-sm font-medium">Lite bilde over hjørnet (valgfritt)</span>
              <ImageManager images={b.image2 ? [b.image2] : []} onChange={(images) => set({ image2: images[0] || undefined })} namePrefix="nettside/seksjon" max={1} />
              {b.image2 && <input value={b.image2Alt ?? ""} onChange={(e) => set({ image2Alt: e.target.value || undefined })} maxLength={200} placeholder="Hva det lille bildet viser" aria-label="Hva det lille bildet viser" className={cn(inputClass, "h-8 px-2.5 text-sm")} />}
              <input value={b.imageAlt ?? ""} onChange={(e) => set({ imageAlt: e.target.value || undefined })} maxLength={200} placeholder="Hva bildet viser (for skjermlesere)" aria-label="Hva bildet viser" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
              <input value={b.imageCaption ?? ""} onChange={(e) => set({ imageCaption: e.target.value || undefined })} maxLength={80} placeholder="Tekst på bildet (valgfritt)" aria-label="Tekst på bildet" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
            </>
          )}
        </div>
      )}
      {kind.fields.includes("images") && (
        <div>
          <span className="mb-1 block text-sm font-medium">Bilder</span>
          <ImageManager images={b.images ?? []} onChange={(images) => set({ images, alts: images.map((src) => b.alts?.[(b.images ?? []).indexOf(src)] ?? "") })} namePrefix="nettside/galleri" max={16} />
          {/* What each picture shows, for screen readers (Ryan 2026-11-26) */}
          {(b.images ?? []).length > 0 && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-medium text-primary">Hva bildene viser</summary>
              <ul className="mt-2 space-y-1.5">
                {(b.images ?? []).map((src, i) => (
                  <li key={src}>
                    <input
                      value={b.alts?.[i] ?? ""}
                      onChange={(e) => set({ alts: (b.images ?? []).map((_, j) => (j === i ? e.target.value : (b.alts?.[j] ?? ""))) })}
                      maxLength={200}
                      placeholder={`Bilde ${i + 1}`}
                      aria-label={`Hva bilde ${i + 1} viser`}
                      className={cn(inputClass, "h-8 px-2.5 text-sm")}
                    />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {kind.fields.includes("items") && kind.item && (
        <div>
          <span className="mb-1.5 block text-sm font-medium">{inlineTexts ? "Rekkefølge og antall" : "Innhold"}</span>
          <ItemList
            items={b.items ?? []}
            onChange={(items) => set({ items })}
            labels={kind.item}
            // A review's stars and where it is from (Ryan 2026-11-26)
            extra={
              b.type === "omtaler"
                ? (item, setItem) => (
                    <div className="mt-1.5 flex gap-1.5">
                      <select value={item.rating ?? ""} onChange={(e) => setItem({ rating: e.target.value ? Number(e.target.value) : undefined })} aria-label="Stjerner" className={cn(inputClass, "h-8 w-28 px-2 text-sm")}>
                        <option value="">Ingen stjerner</option>
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? "stjerne" : "stjerner"}
                          </option>
                        ))}
                      </select>
                      <input value={item.meta ?? ""} onChange={(e) => setItem({ meta: e.target.value || undefined })} maxLength={80} placeholder="Google · mars 2025" aria-label="Hvor og når" className={cn(inputClass, "h-8 min-w-0 flex-1 px-2.5 text-sm")} />
                    </div>
                  )
                : undefined
            }
          />
        </div>
      )}
      {b.type === "omtaler" && <SummaryFields value={b.summary} onChange={(summary) => set({ summary })} />}
      {kind.fields.includes("button") && (
        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={Boolean(b.button)}
              onChange={(e) => set({ button: e.target.checked ? { ...(links.find((l) => l.href === "/kontakt") ?? links[0]) } : undefined })}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            Knapp
          </label>
          {b.button && (
            <div className="space-y-1.5 rounded-xl border bg-card p-2">
              <input value={b.button.label} onChange={(e) => set({ button: { ...b.button!, label: e.target.value } })} maxLength={40} aria-label="Teksten på knappen" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
              <LinkPicker value={b.button.href} onChange={(href) => set({ button: { ...b.button!, href } })} options={links} label="Hvor knappen går" />
            </div>
          )}
        </div>
      )}
      {/* Every section can have things added under its own content (Ryan 2026-11-23) */}
      <ElementFields b={b} set={set} links={links} unsplash={unsplash} inlineTexts={inlineTexts} themeColor={themeColor} />
      {onAddElement && (
        <button type="button" onClick={onAddElement} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <Plus className="h-4 w-4" aria-hidden /> Legg til tekst, bilde, kort, video eller knapp
        </button>
      )}
      <SurfacePicker label="Bakgrunn" value={b.bg} onChange={(bg) => set({ bg: bg as SiteBlock["bg"] })} themeColor={themeColor} />
      {b.bg && (
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={b.edge === "bolge"} onChange={(e) => set({ edge: e.target.checked ? "bolge" : undefined })} className="h-4 w-4 accent-[var(--primary)]" />
          Bølgekant øverst
        </label>
      )}
      {/* Drawn by the layout «Rolig» (rolig.css) */}
      {rolig && (
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={Boolean(b.flush)} onChange={(e) => set({ flush: e.target.checked || undefined })} className="h-4 w-4 accent-[var(--primary)]" />
          Tett på seksjonen over
        </label>
      )}
      <Field label="Adresse på siden" hint={b.anchor ? `Lenk hit med #${b.anchor}` : "Valgfritt. Så andre sider kan lenke rett hit."}>
        <input value={b.anchor ?? ""} onChange={(e) => set({ anchor: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") || undefined })} maxLength={40} placeholder="for-eksempel-team" className={cn(inputClass, "h-9 text-sm")} />
      </Field>
      <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 text-xs text-destructive hover:underline">
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Slett seksjonen
      </button>
    </div>
  );
}

/** Where the reviews are (Ryan 2026-11-26): the rating out of 5, how many, and a link there */
function SummaryFields({ value, onChange }: { value: SiteBlock["summary"]; onChange: (v: SiteBlock["summary"]) => void }) {
  const v = value ?? { rating: 5, count: 1, url: "", source: "Google" };
  return (
    <div className="space-y-1.5">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked ? v : undefined)} className="h-4 w-4 accent-[var(--primary)]" />
        Vis vurderingen der omtalene er
      </label>
      {value && (
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border bg-card p-2">
          <input type="number" min={1} max={5} step={0.1} value={v.rating} onChange={(e) => onChange({ ...v, rating: Number(e.target.value) })} aria-label="Vurdering av 5" className={cn(inputClass, "h-8 px-2 text-sm")} />
          <input type="number" min={1} value={v.count} onChange={(e) => onChange({ ...v, count: Number(e.target.value) })} aria-label="Antall omtaler" className={cn(inputClass, "h-8 px-2 text-sm")} />
          <input value={v.source} onChange={(e) => onChange({ ...v, source: e.target.value })} maxLength={30} aria-label="Hvor (for eksempel Google)" className={cn(inputClass, "h-8 px-2 text-sm")} />
          <input type="url" value={v.url} onChange={(e) => onChange({ ...v, url: e.target.value })} placeholder="https://… (lenke til omtalene)" aria-label="Lenke til omtalene" className={cn(inputClass, "col-span-3 h-8 px-2.5 text-sm")} />
          <p className="col-span-3 text-xs text-foreground/60">Bruk bare ekte tall fra der omtalene står.</p>
        </div>
      )}
    </div>
  );
}
