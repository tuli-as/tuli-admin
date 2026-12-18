"use client";

import { saveConsent } from "@/lib/analytics";
import { CONSENT_LINK } from "./own-texts";

/** A link to «#informasjonskapsler» in the text takes the choice about cookies back, and asks again */
export default function ConsentLinks({ children }: { children: React.ReactNode }) {
  return (
    <div
      onClick={(e) => {
        const link = (e.target as Element).closest("a");
        if (link?.getAttribute("href") !== CONSENT_LINK) return;
        e.preventDefault();
        saveConsent(null);
      }}
    >
      {children}
    </div>
  );
}
