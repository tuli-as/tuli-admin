"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { upload } from "@vercel/blob/client";
import { ChevronLeft, ChevronRight, ImagePlus, Link2, Loader2, Star, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUploadPrefix } from "@/components/admin/UploadPrefix";

interface Props {
  images: string[];
  onChange: (images: string[]) => void;
  /** Used to name uploaded files, e.g. the product slug */
  namePrefix: string;
  /** Most pictures allowed (e.g. 1 for a campaign); no limit when left out */
  max?: number;
  /** The folder in the picture store; «produkter» when left out (staff photos: «behandlere») */
  folder?: "produkter" | "behandlere";
}

interface Pending {
  id: string;
  name: string;
  progress: number;
  error?: string;
}

const MAX_SIDE = 2000;

/** Why the server would not take the upload, in its own words («Bildelagring er ikke satt opp ennå.») */
async function uploadRefusal(): Promise<string> {
  const fallback = "Opplastingen ble stoppet. Prøv igjen, eller legg til bildet fra en lenke.";
  try {
    const res = await fetch("/api/admin/upload", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return res.status === 503 && body?.error ? `${body.error} Legg til bildet fra en lenke så lenge, eller be Tuli om hjelp.` : body?.error || fallback;
  } catch {
    return fallback;
  }
}

/** Downscale big photos (e.g. from a phone) before upload; keeps small images as they are. */
async function prepareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  // Prefer WebP; browsers that cannot encode it return PNG, so fall back to JPEG then
  const webp = await toBlob("image/webp");
  return webp?.type === "image/webp" ? webp : ((await toBlob("image/jpeg")) ?? file);
}

export default function ImageManager({ images, onChange, namePrefix, max, folder = "produkter" }: Props) {
  const uploadPrefix = useUploadPrefix();
  const full = max != null && images.length >= max;
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [urlError, setUrlError] = useState("");

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const uploadFiles = async (files: FileList | File[]) => {
    // Counted now: the field is emptied after the change, and a FileList follows it
    const all = Array.from(files);
    const list = all.filter((f) => f.type.startsWith("image/"));
    const skipped = all.length - list.length;
    const uploaded: string[] = [];
    await Promise.all(
      list.map(async (file) => {
        const id = crypto.randomUUID();
        setPending((p) => [...p, { id, name: file.name, progress: 0 }]);
        try {
          const blob = await prepareImage(file);
          const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
          const result = await upload(`${uploadPrefix}${folder}/${namePrefix || "produkt"}.${ext}`, blob, {
            access: "public",
            handleUploadUrl: "/api/admin/upload",
            contentType: blob.type,
            onUploadProgress: ({ percentage }) =>
              setPending((p) => p.map((x) => (x.id === id ? { ...x, progress: percentage } : x))),
          });
          uploaded.push(result.url);
          setPending((p) => p.filter((x) => x.id !== id));
        } catch (error) {
          const raw = error instanceof Error ? error.message : "";
          // Blob says «Failed to retrieve the client token» when the server refused; the server's reason is
          // what the owner needs (simulering 2026-12-01: the English message said nothing about what to do)
          const message = /client token/i.test(raw) ? await uploadRefusal() : raw || "Opplasting feilet";
          setPending((p) => p.map((x) => (x.id === id ? { ...x, error: message } : x)));
        }
      })
    );
    if (skipped > 0) setUrlError(skipped === 1 ? "Filen er ikke et bilde, så den ble ikke lastet opp." : `${skipped} filer er ikke bilder, så de ble ikke lastet opp.`);
    if (uploaded.length) onChange([...images, ...uploaded].slice(0, max ?? Infinity));
  };

  const addUrl = () => {
    const url = urlInput.trim();
    // Said, not ignored (simulering 2026-12-01: an http address did nothing)
    if (!url.startsWith("https://")) {
      setUrlError("Lenken må begynne med https://");
      return;
    }
    setUrlError("");
    onChange([...images, url].slice(0, max ?? Infinity));
    setUrlInput("");
    setShowUrl(false);
  };

  return (
    <div className="space-y-4">
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((url, i) => (
            <li
              key={url}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={cn(
                "group relative aspect-square cursor-grab overflow-hidden rounded-xl border bg-white active:cursor-grabbing",
                i === 0 && "ring-2 ring-primary ring-offset-2",
                dragIndex === i && "opacity-40"
              )}
            >
              <Image src={url} alt={`Bilde ${i + 1}`} fill unoptimized className="pointer-events-none object-cover" />
              {i === 0 && (
                <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                  Hovedbilde
                </span>
              )}
              <button
                type="button"
                onClick={() => onChange(images.filter((_, j) => j !== i))}
                aria-label={`Fjern bilde ${i + 1}`}
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-background/90 shadow hover:bg-background"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute inset-x-2 bottom-2 flex justify-between gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  onClick={() => move(i, i - 1)}
                  disabled={i === 0}
                  aria-label={`Flytt bilde ${i + 1} til venstre`}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-background/90 shadow disabled:opacity-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {i !== 0 && (
                  <button
                    type="button"
                    onClick={() => move(i, 0)}
                    className="flex items-center gap-1 rounded-full bg-background/90 px-2 text-[11px] shadow"
                  >
                    <Star className="h-3 w-3" aria-hidden /> Hovedbilde
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === images.length - 1}
                  aria-label={`Flytt bilde ${i + 1} til høyre`}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-background/90 shadow disabled:opacity-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pending.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {pending.map((p) => (
            <li key={p.id} className="rounded-xl border bg-background px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">{p.name}</span>
                {p.error ? (
                  <button type="button" onClick={() => setPending((x) => x.filter((y) => y.id !== p.id))} className="text-xs underline">
                    Lukk
                  </button>
                ) : (
                  <span className="tabular-nums text-muted-foreground">{Math.round(p.progress)} %</span>
                )}
              </div>
              {p.error ? (
                <p className="mt-1 text-xs text-danger">{p.error}</p>
              ) : (
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full bg-primary transition-all" style={{ width: `${p.progress}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!full && (
      <>
      <div
        onDragOver={(e) => {
          if (dragIndex !== null) return; // reordering, not a file drop
          e.preventDefault();
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(e) => {
          if (dragIndex !== null) return;
          e.preventDefault();
          setDropActive(false);
          if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors",
          dropActive ? "border-primary bg-primary/5" : "border-border bg-background"
        )}
      >
        {pending.some((p) => !p.error) ? (
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
        ) : (
          <ImagePlus className="h-6 w-6 text-primary" aria-hidden />
        )}
        <p className="mt-3 text-sm">
          Dra bilder hit, eller{" "}
          <button type="button" onClick={() => fileInput.current?.click()} className="font-medium text-primary underline underline-offset-2">
            velg fra maskinen
          </button>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">JPG, PNG eller WebP. Store bilder gjøres mindre automatisk.</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={max == null || max > 1}
          hidden
          onChange={(e) => {
            if (e.target.files?.length) uploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {showUrl ? (
        <div className="flex gap-2">
          <input
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setUrlError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addUrl();
              }
            }}
            placeholder="https://…"
            aria-label="Bildeadresse"
            className="h-10 flex-1 rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button type="button" onClick={addUrl} className="rounded-xl border px-4 text-sm hover:bg-secondary">
            Legg til
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setShowUrl(true)} className="inline-flex items-center gap-1.5 text-xs text-foreground/65 hover:text-foreground">
          <Link2 className="h-3.5 w-3.5" aria-hidden /> Legg til bilde fra lenke
        </button>
      )}
      {urlError && (
        <p role="alert" className="text-xs text-danger">
          {urlError}
        </p>
      )}
      </>
      )}
    </div>
  );
}
