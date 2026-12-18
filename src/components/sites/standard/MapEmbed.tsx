"use client";

import { useEffect, useState } from "react";

const KEY = "vis-kart";

/**
 * A map from Google Maps for the address (Finn oss «kart», Ryan 2026-11-26: a customer's «Besøk oss»).
 * Google Maps can set cookies, so it is loaded only when the visitor asks for it; the choice is kept in
 * this browser. Until then a link to Google Maps.
 */
export default function MapEmbed({ address }: { address: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the choice lives in localStorage, only readable after mount
      setOn(localStorage.getItem(KEY) === "1");
    } catch {}
  }, []);
  const show = () => {
    setOn(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };
  const query = encodeURIComponent(address);
  return (
    <div className="kort relative aspect-[3/2] overflow-hidden rounded-3xl bg-secondary">
      {on ? (
        <iframe
          src={`https://maps.google.com/maps?q=${query}&z=11&output=embed`}
          title={`Kart: ${address}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="max-w-sm text-sm text-foreground/70">Kartet vises fra Google Maps, som kan sette informasjonskapsler.</p>
          <button type="button" onClick={show} data-slot="button" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:opacity-90">
            Vis kart
          </button>
          <a href={`https://www.google.com/maps/search/?api=1&query=${query}`} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4">
            Åpne i Google Maps
          </a>
        </div>
      )}
    </div>
  );
}
