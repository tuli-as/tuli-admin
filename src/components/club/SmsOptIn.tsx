"use client";

import { useState } from "react";

// Offers by SMS need their own yes (markedsføringsloven § 15), separate from e-mail. Optional:
// the number is only asked for when the box is ticked.

export default function SmsOptIn({ defaultPhone = "" }: { defaultPhone?: string }) {
  const [checked, setChecked] = useState(false);
  return (
    <div className="rounded-xl border border-dashed p-3.5 text-sm">
      <label className="flex cursor-pointer items-start gap-3 leading-snug">
        <input
          type="checkbox"
          name="smsConsent"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
        />
        <span>
          <span className="font-medium">Ja takk, send meg tilbud på SMS også</span>
          <span className="block text-foreground/65">Valgfritt. Du kan når som helst slutte å få SMS under Min konto.</span>
        </span>
      </label>
      {checked && (
        <label className="mt-3 block">
          <span className="mb-1.5 block font-medium">Mobilnummer</span>
          <input
            name="smsPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            defaultValue={defaultPhone}
            placeholder="912 34 567"
            pattern="^(\+47|0047)?\s*[49](\s*\d){7}$"
            title="Et norsk mobilnummer med 8 siffer"
            className="h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
      )}
    </div>
  );
}
