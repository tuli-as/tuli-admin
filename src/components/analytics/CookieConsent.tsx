"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { onConsentChange, readConsent, saveConsent } from "@/lib/analytics";

/**
 * Asks for consent to statistics cookies. "Godta" and "Avslå" are equally easy, as ekomloven and
 * GDPR require: making "Avslå" harder (a second step, ticking boxes) would make the consent invalid.
 * Instead the text says plainly what the statistics are for. Shown until the visitor chooses, and
 * again from "Endre samtykke" in the footer. If Google Ads is ever linked, "ikke til reklame" must go.
 */
export default function CookieConsent({ gaId, title, text }: { gaId: string; /** The business's own words (copy «samtykke.*», Ryan 2026-11-26) */ title: string; text: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!gaId) return;
    const sync = () => setOpen(readConsent() === null);
    sync();
    return onConsentChange((consent) => setOpen(consent === null));
  }, [gaId]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label="Samtykke til informasjonskapsler"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-lg rounded-2xl border bg-card p-5 text-sm shadow-xl print:hidden sm:inset-x-auto sm:right-4 sm:bottom-4"
    >
      <p className="font-medium">{title}</p>
      <p className="mt-1.5 text-foreground/75">
        {text}{" "}
        <Link href="/personvern" className="underline underline-offset-2">
          Les mer
        </Link>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => saveConsent("denied")}
          className="h-10 rounded-full border bg-background font-medium transition-colors hover:bg-secondary"
        >
          Avslå
        </button>
        <button
          type="button"
          onClick={() => saveConsent("granted")}
          className="h-10 rounded-full bg-primary font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Godta
        </button>
      </div>
    </div>
  );
}
