"use client";

import { useEffect, useRef, useState } from "react";
import { onConsentChange, readConsent, saveConsent } from "@/lib/analytics";

/**
 * Cookie consent in the layout «Luftig»: «Avvis» and «Godta» are equally large and equally visible. The
 * choice is the template's own (src/lib/analytics.ts). Drawn only when there is something to ask about
 * (luftig/Layout.tsx); the words are the business's (copy «samtykke.*»).
 */
export default function Consent({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const firstButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the choice lives in localStorage, only readable after mount
    setOpen(readConsent() === null);
    return onConsentChange((consent) => {
      setOpen(consent === null);
      if (consent === null) requestAnimationFrame(() => firstButton.current?.focus());
    });
  }, []);

  if (!open) return null;
  return (
    <div className="consent" id="consent" role="dialog" aria-labelledby="consent-title">
      <h2 id="consent-title">{title}</h2>
      <p>
        {text} <a href="/personvern">Les mer</a>
      </p>
      <div className="consent-btns">
        <button ref={firstButton} className="btn btn-line" type="button" onClick={() => saveConsent("denied")}>
          Avvis
        </button>
        <button className="btn btn-line" type="button" onClick={() => saveConsent("granted")}>
          Godta
        </button>
      </div>
    </div>
  );
}
