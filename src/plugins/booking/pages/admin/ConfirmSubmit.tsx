"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

// A submit button that asks once before it takes something away (simulering 2026-12-01: a member of staff, a
// bookable choice and a room were deleted at the first tap). Inside the form it sends; «Nei» puts it back.

export default function ConfirmSubmit({ label, question, yes = "Ja, slett", className = "" }: { label: React.ReactNode; question: string; yes?: string; className?: string }) {
  const [asking, setAsking] = useState(false);
  const { pending } = useFormStatus();
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={className}>
        {label}
      </button>
    );
  }
  return (
    <span role="group" aria-label={question} className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-foreground/80">{question}</span>
      <button type="submit" disabled={pending} className="rounded-full bg-destructive px-3 py-1 text-white hover:bg-destructive/90 disabled:opacity-60">
        {pending ? "Sletter …" : yes}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="rounded-full border px-3 py-1 hover:bg-secondary">
        Nei
      </button>
    </span>
  );
}
