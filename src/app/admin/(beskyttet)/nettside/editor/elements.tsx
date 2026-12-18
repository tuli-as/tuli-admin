"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { ArrowDown, ArrowUp, Columns2, Columns3, Columns4, Film, ImageIcon, LayoutGrid, List, Loader2, Plus, RectangleHorizontal, SquareStack, Trash2, Type, Upload, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useUploadPrefix } from "@/components/admin/UploadPrefix";
import { cn } from "@/lib/utils";
import { videoSource } from "@/lib/tenant/rich-text";
import type { ButtonLook, SiteBlock, SiteElement, SiteLink, Surface } from "@/lib/tenant/types";
import ImageManager from "@/components/admin/ImageManager";
import { inputClass } from "@/components/admin/form-styles";
import { LinkPicker, Segmented, SurfacePicker, iconButton, move } from "./controls";
import UnsplashPicker from "./UnsplashPicker";

// What the owner adds to a section in the website builder, under its own content (Ryan 2026-11-22):
// a text (written on the page), a picture, a card, a video or a button, as many as they like, and in one,
// two or three columns, so a section can be split in two (Ryan 2026-11-23). Drawn by Elements in
// Blocks.tsx, checked by cleanElements in rich-text.ts.

export const ELEMENT_KINDS = [
  { kind: "tekst", label: "Tekst", text: "Et avsnitt dere skriver rett i siden.", icon: Type },
  { kind: "bilde", label: "Bilde", text: "Last opp, eller velg fra Unsplash.", icon: ImageIcon },
  { kind: "kort", label: "Kort", text: "Bilde, tittel og tekst i en ramme, med lenke hvis dere vil.", icon: SquareStack },
  { kind: "video", label: "Video", text: "Fra YouTube eller Vimeo, eller en kort video dere laster opp.", icon: Film },
  { kind: "knapp", label: "Knapp", text: "Til en side på nettsiden, eller en annen adresse.", icon: RectangleHorizontal },
  { kind: "liste", label: "Liste", text: "Punkter med hake, nummererte steg, eller tall med linjer.", icon: List },
] as const;
export type ElementKind = (typeof ELEMENT_KINDS)[number]["kind"];

/** Ready-made layouts: the section split in two or three, with what goes in each part */
export const ELEMENT_LAYOUTS = [
  { id: "tekst-bilde", label: "Tekst og bilde side om side", text: "Seksjonen delt i to: tekst til venstre, bilde til høyre.", icon: Columns2, kinds: ["tekst", "bilde"], columns: 2 },
  { id: "to-tekster", label: "To tekster side om side", text: "To tekstbokser ved siden av hverandre.", icon: Columns2, kinds: ["tekst", "tekst"], columns: 2 },
  { id: "tre-kort", label: "Tre kort", text: "Tre kort ved siden av hverandre, for eksempel det dere tilbyr.", icon: Columns3, kinds: ["kort", "kort", "kort"], columns: 3 },
  { id: "to-bilder", label: "To bilder side om side", text: "To bilder ved siden av hverandre.", icon: LayoutGrid, kinds: ["bilde", "bilde"], columns: 2 },
  { id: "fire-kort", label: "Fire kort", text: "Fire kort med bilde, to og to på mobil, for eksempel veier inn til det dere tilbyr.", icon: Columns4, kinds: ["kort", "kort", "kort", "kort"], columns: 4 },
] as const satisfies readonly { id: string; label: string; text: string; icon: unknown; kinds: readonly ElementKind[]; columns: 2 | 3 | 4 }[];
export type ElementLayout = (typeof ELEMENT_LAYOUTS)[number];

export function newElement(kind: ElementKind, links: SiteLink[]): SiteElement {
  const id = `el-${Math.random().toString(36).slice(2, 9)}`;
  if (kind === "tekst") return { id, kind, text: "" };
  if (kind === "bilde") return { id, kind, src: "" };
  if (kind === "video") return { id, kind, url: "" };
  if (kind === "kort") return { id, kind, title: "", text: "" };
  if (kind === "liste") return { id, kind, style: "hake", items: [{ text: "" }, { text: "" }, { text: "" }] };
  const to = links.find((l) => l.href === "/kontakt") ?? links[0];
  return { id, kind, label: to?.label ?? "Les mer", href: to?.href ?? "" };
}

/** «Legg til» in a section's toolbar: what can be added, one thing or a ready-made layout */
export function AddElementDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (kinds: readonly ElementKind[], columns?: 2 | 3 | 4) => void;
}) {
  const option = "flex h-full w-full items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogTitle>Legg til i seksjonen</DialogTitle>
        <DialogDescription>Kommer under det som står i seksjonen nå, og kan flyttes etterpå. Legg til så mange dere vil.</DialogDescription>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ELEMENT_KINDS.map((k) => (
            <li key={k.kind}>
              <button type="button" onClick={() => onAdd([k.kind])} className={option}>
                <k.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block text-sm font-medium">{k.label}</span>
                  <span className="mt-0.5 block text-xs text-foreground/65">{k.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <h3 className="mt-2 text-sm font-semibold">Del seksjonen</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ELEMENT_LAYOUTS.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => onAdd(l.kinds, l.columns)} className={option}>
                <l.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block text-sm font-medium">{l.label}</span>
                  <span className="mt-0.5 block text-xs text-foreground/65">{l.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** The elements of a section in its settings: their order, and what is not a text */
export function ElementFields({
  b,
  set,
  links,
  unsplash,
  inlineTexts = false,
  themeColor,
}: {
  /** A section, or the hero (which has no type) */
  b: { type?: SiteBlock["type"]; elements?: SiteElement[]; columns?: 2 | 3 | 4 };
  set: (patch: { elements?: SiteElement[]; columns?: 2 | 3 | 4 }) => void;
  links: SiteLink[];
  unsplash: boolean;
  /** For the colours a button can have */
  themeColor: string;
  /** The texts are written on the page itself (the builder); else here */
  inlineTexts?: boolean;
}) {
  const list = b.elements ?? [];
  if (!list.length) return null;
  const setList = (next: SiteElement[]) => set({ elements: next });
  const change = (id: string, patch: Partial<SiteElement>) => setList(list.map((e) => (e.id === id ? ({ ...e, ...patch } as SiteElement) : e)));
  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium">Lagt til i seksjonen</span>
      {(list.length > 1 || b.type === "kolonner") && (
        <Segmented
          label="Oppsett"
          value={String(b.columns ?? (b.type === "kolonner" ? 2 : 1))}
          onChange={(v) => set({ columns: v === "2" ? 2 : v === "3" ? 3 : v === "4" ? 4 : undefined })}
          options={[
            { value: "1", label: "Under hverandre" },
            { value: "2", label: "2" },
            { value: "3", label: "3" },
            { value: "4", label: "4" },
          ]}
        />
      )}
      <ul className="space-y-2">
        {list.map((e, i) => {
          const kind = ELEMENT_KINDS.find((k) => k.kind === e.kind)!;
          return (
            <li key={e.id} id={`element-${e.id}`} className="scroll-mt-4 rounded-xl border bg-background p-2.5">
              <div className="flex items-center gap-1">
                <kind.icon className="h-4 w-4 text-foreground/60" aria-hidden />
                <span className="flex-1 text-sm font-medium">{kind.label}</span>
                <button type="button" onClick={() => setList(move(list, i, i - 1))} disabled={i === 0} aria-label="Flytt opp" className={iconButton}>
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button type="button" onClick={() => setList(move(list, i, i + 1))} disabled={i === list.length - 1} aria-label="Flytt ned" className={iconButton}>
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button type="button" onClick={() => setList(list.filter((x) => x.id !== e.id))} aria-label={`Fjern ${kind.label.toLowerCase()}`} className={iconButton}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {/* A heading as the logo, the words read aloud (Ryan 2026-11-26) */}
                {e.kind === "tekst" && (e.look?.tag === "h1" || e.look?.tag === "h2") && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(e.look?.logo)} onChange={(ev) => change(e.id, { look: { ...e.look, logo: ev.target.checked ? true : undefined } })} className="h-4 w-4 accent-[var(--primary)]" />
                    Vis logoen i stedet for teksten
                  </label>
                )}
                {e.kind === "tekst" && e.look?.tag === "over" && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(e.look.line)} onChange={(ev) => change(e.id, { look: { ...e.look, line: ev.target.checked ? true : undefined } })} className="h-4 w-4 accent-[var(--primary)]" />
                    Strek foran teksten
                  </label>
                )}
                {e.kind === "tekst" &&
                  (inlineTexts ? (
                    <p className="text-xs text-foreground/60">Skrives rett i siden. Marker ord for fet, kursiv eller lenke.</p>
                  ) : (
                    <textarea value={e.text} onChange={(ev) => change(e.id, { text: ev.target.value })} rows={4} maxLength={3000} aria-label="Teksten" className={cn(inputClass, "h-auto py-2 text-sm")} />
                  ))}
                {e.kind === "bilde" && (
                  <>
                    <ImageManager images={e.src ? [e.src] : []} onChange={(images) => change(e.id, { src: images[0] ?? "", credit: undefined })} namePrefix="nettside/element" max={1} />
                    {unsplash && <UnsplashPicker onPick={(url, credit) => change(e.id, { src: url, credit })} />}
                    <input
                      value={e.alt ?? ""}
                      onChange={(ev) => change(e.id, { alt: ev.target.value })}
                      maxLength={200}
                      placeholder="Hva bildet viser (for skjermlesere)"
                      aria-label="Hva bildet viser"
                      className={cn(inputClass, "h-8 px-2.5 text-sm")}
                    />
                    {/* The picture as the page's heading: a logo or a wordmark (Ryan 2026-11-26) */}
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input type="checkbox" checked={Boolean(e.heading)} onChange={(ev) => change(e.id, { heading: ev.target.checked ? true : undefined })} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                      <span>
                        Bildet er sidens overskrift
                        <span className="block text-xs text-foreground/55">For en logo eller et ordmerke. Skriv navnet over, så det leses opp.</span>
                      </span>
                    </label>
                    <Segmented
                      label="Størrelse"
                      value={e.size ?? "middels"}
                      onChange={(size) => change(e.id, { size: size === "middels" ? undefined : size })}
                      options={[
                        { value: "liten", label: "Liten" },
                        { value: "middels", label: "Middels" },
                        { value: "stor", label: "Full bredde" },
                      ]}
                    />
                  </>
                )}
                {e.kind === "kort" && (
                  <>
                    {inlineTexts ? (
                      <p className="text-xs text-foreground/60">Tittelen og teksten skrives rett i kortet på siden.</p>
                    ) : (
                      <>
                        <input value={e.title} onChange={(ev) => change(e.id, { title: ev.target.value })} maxLength={200} placeholder="Tittel" aria-label="Tittel på kortet" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                        <textarea value={e.text ?? ""} onChange={(ev) => change(e.id, { text: ev.target.value })} rows={3} maxLength={1000} placeholder="Tekst" aria-label="Teksten på kortet" className={cn(inputClass, "h-auto py-2 text-sm")} />
                      </>
                    )}
                    <ImageManager images={e.image ? [e.image] : []} onChange={(images) => change(e.id, { image: images[0] || undefined, credit: undefined })} namePrefix="nettside/element" max={1} />
                    {unsplash && <UnsplashPicker onPick={(url, credit) => change(e.id, { image: url, credit })} />}
                    {e.image && (
                      <input
                        value={e.alt ?? ""}
                        onChange={(ev) => change(e.id, { alt: ev.target.value })}
                        maxLength={200}
                        placeholder="Hva bildet viser (for skjermlesere)"
                        aria-label="Hva bildet på kortet viser"
                        className={cn(inputClass, "h-8 px-2.5 text-sm")}
                      />
                    )}
                    <LinkPicker value={e.href ?? ""} onChange={(href) => change(e.id, { href: href || undefined })} options={links} label="Hvor kortet går" none="Ingen lenke" />
                    {e.href && (
                      <input value={e.cta ?? ""} onChange={(ev) => change(e.id, { cta: ev.target.value || undefined })} maxLength={40} placeholder="Les mer" aria-label="Teksten på lenken" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                    )}
                    {/* Ryan 2026-11-26: the picture's shape, without frame (a person), a role and more behind «Les mer» */}
                    <Segmented
                      label="Bildet"
                      value={e.shape ?? "liggende"}
                      onChange={(shape) => change(e.id, { shape: shape === "liggende" ? undefined : shape })}
                      options={[
                        { value: "liggende", label: "Liggende" },
                        { value: "kvadrat", label: "Kvadrat" },
                        { value: "staende", label: "Stående" },
                      ]}
                    />
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" checked={Boolean(e.open)} onChange={(ev) => change(e.id, { open: ev.target.checked || undefined })} className="h-4 w-4 accent-[var(--primary)]" />
                      Uten ramme, for eksempel en person på teamet
                    </label>
                    {e.open && (
                      <input value={e.subtitle ?? ""} onChange={(ev) => change(e.id, { subtitle: ev.target.value || undefined })} maxLength={120} placeholder="Rolle, for eksempel «Daglig leder»" aria-label="Linjen under tittelen" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                    )}
                    <textarea
                      value={e.more ?? ""}
                      onChange={(ev) => change(e.id, { more: ev.target.value || undefined })}
                      rows={3}
                      maxLength={4000}
                      placeholder="Mer tekst bak «Les mer» (valgfritt)"
                      aria-label="Mer tekst bak «Les mer»"
                      className={cn(inputClass, "h-auto py-2 text-sm")}
                    />
                  </>
                )}
                {e.kind === "liste" && <ListFields e={e} onChange={(patch) => change(e.id, patch)} inlineTexts={inlineTexts} />}
                {e.kind === "video" && <VideoField url={e.url} onChange={(url) => change(e.id, { url })} />}
                {e.kind === "knapp" && (
                  <>
                    {/* Here too, though it can be written on the page (Ryan 2026-11-24) */}
                    <input value={e.label} onChange={(ev) => change(e.id, { label: ev.target.value })} maxLength={40} placeholder="Tekst på knappen" aria-label="Teksten på knappen" className={cn(inputClass, "h-8 px-2.5 text-sm")} />
                    <LinkPicker value={e.href} onChange={(href) => change(e.id, { href })} options={links} label="Hvor knappen går" />
                    <ButtonLookFields
                      variant={e.variant ?? "fylt"}
                      look={e.look}
                      themeColor={themeColor}
                      onChange={(patch) => change(e.id, { ...("variant" in patch ? { variant: patch.variant === "fylt" ? undefined : patch.variant } : {}), ...("look" in patch ? { look: patch.look } : {}) })}
                    />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A list's look and its points (Ryan 2026-11-26); the words are written on the page in the builder */
function ListFields({ e, onChange, inlineTexts }: { e: Extract<SiteElement, { kind: "liste" }>; onChange: (patch: Partial<Extract<SiteElement, { kind: "liste" }>>) => void; inlineTexts: boolean }) {
  const items = e.items;
  const setItems = (next: typeof items) => onChange({ items: next });
  return (
    <div className="space-y-2">
      <Segmented
        label="Utseende"
        value={e.style ?? "hake"}
        onChange={(style) => onChange({ style: style === "hake" ? undefined : style })}
        options={[
          { value: "hake", label: "Hake" },
          { value: "steg", label: "Steg" },
          { value: "tall", label: "01, 02 …" },
        ]}
      />
      {inlineTexts && <p className="text-xs text-foreground/60">Punktene skrives rett i siden.{e.style === "steg" ? " Hvert steg har en tittel og en tekst." : ""}</p>}
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-1">
            {inlineTexts ? (
              <span className="min-w-0 flex-1 truncate py-1 text-sm text-foreground/75">{it.title || it.text || `Punkt ${i + 1}`}</span>
            ) : (
              <span className="min-w-0 flex-1 space-y-1">
                {e.style === "steg" && <input value={it.title ?? ""} onChange={(ev) => setItems(items.map((x, j) => (j === i ? { ...x, title: ev.target.value } : x)))} maxLength={200} placeholder="Steget" aria-label={`Tittel på steg ${i + 1}`} className={cn(inputClass, "h-8 px-2.5 text-sm")} />}
                <input value={it.text} onChange={(ev) => setItems(items.map((x, j) => (j === i ? { ...x, text: ev.target.value } : x)))} maxLength={1000} placeholder="Punktet" aria-label={`Punkt ${i + 1}`} className={cn(inputClass, "h-8 px-2.5 text-sm")} />
              </span>
            )}
            <button type="button" onClick={() => setItems(move(items, i, i - 1))} disabled={i === 0} aria-label="Flytt opp" className={iconButton}>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button type="button" onClick={() => setItems(move(items, i, i + 1))} disabled={i === items.length - 1} aria-label="Flytt ned" className={iconButton}>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={`Fjern punkt ${i + 1}`} className={iconButton}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {items.length < 12 && (
        <button type="button" onClick={() => setItems([...items, { text: "" }])} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <Plus className="h-4 w-4" aria-hidden /> Legg til punkt
        </button>
      )}
    </div>
  );
}

/** A link to YouTube or Vimeo, or a short video uploaded here (at most 50 MB, api/admin/upload) */
export function VideoField({ url, onChange, fileOnly = false }: { url: string; onChange: (url: string) => void; /** Only a file uploaded here (the hero's background) */ fileOnly?: boolean }) {
  const prefix = useUploadPrefix();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState(url);
  const wrong = typed.trim() !== "" && !videoSource(typed) && !(fileOnly && typed.startsWith("/"));
  const send = async (file: File) => {
    setError("");
    if (file.size > 50 * 1024 * 1024) return setError("Videoen er større enn 50 MB. Legg den på YouTube eller Vimeo, og lim inn lenken.");
    const ext = file.type === "video/webm" ? "webm" : file.type === "video/quicktime" ? "mov" : "mp4";
    setProgress(0);
    try {
      const result = await upload(`${prefix}nettside/video/video.${ext}`, file, {
        access: "public",
        handleUploadUrl: "/api/admin/upload",
        contentType: file.type,
        onUploadProgress: ({ percentage }) => setProgress(percentage),
      });
      setTyped(result.url);
      onChange(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opplastingen feilet.");
    } finally {
      setProgress(null);
    }
  };
  const picker = <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" tabIndex={-1} onChange={(e) => e.target.files?.[0] && void send(e.target.files[0])} />;
  // The hero's background: only a file, silent and on a loop
  if (fileOnly)
    return (
      <div className="space-y-1.5">
        {url && (
          <p className="flex items-center gap-2 text-xs text-foreground/70">
            <Film className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{url.split("/").pop()}</span>
            <button type="button" onClick={() => onChange("")} className="font-medium text-destructive hover:underline">
              Fjern
            </button>
          </p>
        )}
        {picker}
        <button type="button" onClick={() => input.current?.click()} disabled={progress !== null} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:opacity-60">
          {progress !== null ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
          {progress !== null ? `Laster opp … ${Math.round(progress)} %` : url ? "Last opp en annen video" : "Last opp en video (høyst 50 MB)"}
        </button>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  return (
    <div className="space-y-1.5">
      <input
        type="url"
        inputMode="url"
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          if (!e.target.value.trim() || videoSource(e.target.value)) onChange(e.target.value.trim());
        }}
        placeholder="https://www.youtube.com/watch?v=…"
        aria-label="Lenke til videoen"
        aria-invalid={wrong || undefined}
        className={cn(inputClass, "h-8 px-2.5 text-sm", wrong && "border-destructive")}
      />
      {wrong && <p className="text-xs text-destructive">Lim inn en lenke til en video på YouTube eller Vimeo.</p>}
      {picker}
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={progress !== null}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:opacity-60"
      >
        {progress !== null ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
        {progress !== null ? `Laster opp … ${Math.round(progress)} %` : "Eller last opp en video (høyst 50 MB)"}
      </button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/**
 * A button's look, when it is clicked in the builder (Ryan 2026-11-24): filled or with a border, its
 * colour (the same choices as a background), its shape and its size. Drawn by buttonLookProps (looks.ts).
 */
export function ButtonLookFields({
  variant,
  look,
  themeColor,
  onChange,
}: {
  variant: "fylt" | "kant";
  look: ButtonLook | undefined;
  themeColor: string;
  onChange: (patch: { variant?: "fylt" | "kant"; look?: ButtonLook }) => void;
}) {
  const set = (patch: Partial<ButtonLook>) => {
    const next = { ...look, ...patch };
    onChange({ look: next.color || next.shape || next.size || next.icon ? next : undefined });
  };
  return (
    <div className="space-y-3">
      <Segmented
        label="Utseende"
        value={variant}
        onChange={(v) => onChange({ variant: v })}
        options={[
          { value: "fylt", label: "Fylt" },
          { value: "kant", label: "Med kant" },
        ]}
      />
      <SurfacePicker label="Farge" value={look?.color} onChange={(color) => set({ color: color as Surface | undefined })} noneLabel="Som nettsiden" themeColor={themeColor} />
      <Segmented
        label="Form"
        value={look?.shape ?? "standard"}
        onChange={(shape) => set({ shape: shape === "standard" ? undefined : shape })}
        options={[
          { value: "standard", label: "Som resten" },
          { value: "rund", label: "Rund" },
          { value: "myk", label: "Myk" },
          { value: "firkantet", label: "Firkantet" },
        ]}
      />
      <Segmented
        label="Størrelse"
        value={look?.size ?? "l"}
        onChange={(size) => set({ size: size === "l" ? undefined : size })}
        options={[
          { value: "s", label: "Liten" },
          { value: "m", label: "Middels" },
          { value: "l", label: "Stor" },
        ]}
      />
      {/* A small picture before the words (Ryan 2026-11-26) */}
      <Segmented
        label="Ikon"
        value={look?.icon ?? "ingen"}
        onChange={(icon) => set({ icon: icon === "ingen" ? undefined : icon })}
        options={[
          { value: "ingen", label: "Ingen" },
          { value: "kalender", label: "Kalender" },
          { value: "pil", label: "Pil" },
          { value: "instagram", label: "Instagram" },
        ]}
      />
    </div>
  );
}
