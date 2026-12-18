"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BROWSER_KEYS, moveOldKey } from "@/lib/browser-keys";
import { cn } from "@/lib/utils";
import type { PickupPoint } from "../../../shared/pickup-point";
import { searchPickupPoints } from "./actions";

const STORAGE_KEY = BROWSER_KEYS.pickupPoint;

/** The pickup point chosen on an earlier visit (only a convenience; may be missing) */
export function rememberedPickupPoint(): PickupPoint | null {
  moveOldKey(STORAGE_KEY);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PickupPoint) : null;
  } catch {
    return null;
  }
}

function remember(point: PickupPoint | null) {
  try {
    if (point) localStorage.setItem(STORAGE_KEY, JSON.stringify(point));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the choice still works for this visit
  }
}

const formatDistance = (km?: number) =>
  km == null ? null : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} km`;

/**
 * Lets the customer choose where to collect the parcel. Optional: without a choice the
 * carrier sends it to the pickup point nearest the delivery address.
 */
export default function PickupPointPicker({
  value,
  onChange,
}: {
  value: PickupPoint | null;
  onChange: (point: PickupPoint | null) => void;
}) {
  const [postcode, setPostcode] = useState(value?.postcode ?? "");
  const [points, setPoints] = useState<PickupPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [searching, startSearch] = useTransition();

  const choose = (point: PickupPoint | null) => {
    onChange(point);
    remember(point);
  };

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startSearch(async () => {
      const result = await searchPickupPoints(postcode).catch(() => ({ error: "Noe gikk galt. Prøv igjen." }));
      if ("unavailable" in result) {
        // The shipping product has no pickup points to choose from: nothing to pick
        setHidden(true);
        choose(null);
      } else if ("error" in result) {
        setError(result.error);
        setPoints(null);
      } else {
        setPoints(result.points);
        choose(result.points[0]);
      }
    });
  };

  if (hidden) return null;

  return (
    <section className="mt-4 border-t pt-4 text-sm" aria-labelledby="hentested">
      <h3 id="hentested" className="flex items-center gap-2 font-medium">
        <MapPin className="h-4 w-4 text-primary" aria-hidden /> Hentested
      </h3>

      {value && !points ? (
        <div className="mt-2 flex items-start justify-between gap-3 rounded-xl bg-secondary/60 px-3 py-2.5">
          <p className="min-w-0">
            <span className="block font-medium">{value.name}</span>
            <span className="block text-foreground/65">
              {value.address1}, {value.postcode} {value.city}
            </span>
          </p>
          <button
            type="button"
            onClick={() => choose(null)}
            className="shrink-0 text-foreground/70 underline underline-offset-2 hover:text-foreground"
          >
            Endre
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-xs text-foreground/65">
            Velg hvor du vil hente pakken. Hopper du over, sender vi den til hentestedet nærmest adressen din.
          </p>
          <form onSubmit={search} className="mt-2 flex gap-2">
            <input
              value={postcode}
              onChange={(e) => setPostcode(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="Postnummer"
              aria-label="Postnummer"
              inputMode="numeric"
              autoComplete="postal-code"
              required
              className="h-10 min-w-0 flex-1 rounded-full border bg-background px-4 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button type="submit" variant="outline" disabled={searching || postcode.length !== 4} className="h-10 rounded-full">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Søker" /> : "Finn"}
            </Button>
          </form>
        </>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs text-[#7A4A42]">
          {error}
        </p>
      )}

      {points && (
        <fieldset className="mt-3">
          <legend className="sr-only">Velg hentested</legend>
          <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {points.map((p) => {
              const selected = value?.number === p.number;
              return (
                <li key={p.number}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors",
                      selected ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/60"
                    )}
                  >
                    <input
                      type="radio"
                      name="hentested"
                      checked={selected}
                      onChange={() => {
                        choose(p);
                        setPoints(null);
                      }}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                        selected ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30"
                      )}
                      aria-hidden
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug">{p.name}</span>
                      <span className="block text-xs text-foreground/65">
                        {p.address1}, {p.postcode} {p.city}
                      </span>
                    </span>
                    {formatDistance(p.distanceKm) && (
                      <span className="shrink-0 text-xs tabular-nums text-foreground/60">{formatDistance(p.distanceKm)}</span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </section>
  );
}
