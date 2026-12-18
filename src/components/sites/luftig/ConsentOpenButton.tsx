"use client";

import { saveConsent } from "@/lib/analytics";

/** Asks about cookies again (src/lib/analytics.ts) */
export default function ConsentOpenButton() {
  return (
    <button type="button" onClick={() => saveConsent(null)}>
      Informasjonskapsler
    </button>
  );
}
