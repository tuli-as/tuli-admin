"use client";

import { saveConsent } from "@/lib/analytics";

/** Footer link that reopens the cookie question */
export default function ConsentSettingsLink({ className, gaId }: { className?: string; gaId: string }) {
  if (!gaId) return null;
  return (
    <button type="button" onClick={() => saveConsent(null)} className={className}>
      Endre samtykke til informasjonskapsler
    </button>
  );
}
