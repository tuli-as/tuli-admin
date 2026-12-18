"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { inputClass } from "@/components/admin/form-styles";
import type { PhotoCredit } from "@/lib/tenant/types";

interface Photo {
  id: string;
  thumb: string;
  url: string;
  alt: string;
  credit: PhotoCredit;
  downloadLocation: string;
}

/**
 * «Finn bilde hos Unsplash» (Ryan 2026-11-22): search, pick, and the photo is used with the
 * photographer's name (shown on the site, as Unsplash asks). Only when Tuli's Unsplash key is set up.
 */
export default function UnsplashPicker({ onPick, suggestion = "" }: { onPick: (url: string, credit: PhotoCredit) => void; suggestion?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(suggestion);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/unsplash?q=${encodeURIComponent(query.trim())}`);
      const data = (await res.json()) as { photos?: Photo[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Noe gikk galt.");
      setPhotos(data.photos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Noe gikk galt.");
    } finally {
      setBusy(false);
    }
  };

  const pick = (p: Photo) => {
    onPick(p.url, p.credit);
    setOpen(false);
    // Unsplash's guidelines: report that the photo was chosen
    void fetch("/api/admin/unsplash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ downloadLocation: p.downloadLocation }) });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <Search className="h-3.5 w-3.5" aria-hidden /> Finn bilde hos Unsplash
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle>Finn et bilde</DialogTitle>
        <DialogDescription>Gratis bilder fra Unsplash. Fotografens navn står ved bildet på nettsiden.</DialogDescription>
        {/* A form of its own inside the dialog, so Enter searches and does not save the website */}
        <form onSubmit={search} className="flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="For eksempel frisør, kafé eller blomster" aria-label="Søk" className={inputClass} autoFocus />
          <button type="submit" disabled={busy} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />} Søk
          </button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {photos && photos.length === 0 && <p className="text-sm text-foreground/70">Fant ingen bilder. Prøv et annet ord.</p>}
        {photos && photos.length > 0 && (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {photos.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => pick(p)} className="group block w-full overflow-hidden rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Unsplash's own small photo, as their guidelines ask */}
                  <img src={p.thumb} alt={p.alt} className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  <span className="mt-1 block truncate text-xs text-foreground/60">{p.credit.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
