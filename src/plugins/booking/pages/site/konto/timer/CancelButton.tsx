"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { cancelMyBooking } from "./actions";

// «Avbestill» asks once before it cancels (Ryan 2026-11-30, from the customer test: one tap on a phone cancelled
// the booking at once). The second tap sends the form; «Nei» puts it back.

function Yes() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-full bg-destructive px-4 py-2 text-white hover:bg-destructive/90 disabled:opacity-60">
      {pending ? "Avbestiller …" : "Ja, avbestill"}
    </button>
  );
}

export default function CancelButton({ id, refund }: { id: string; refund?: string }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="rounded-full border px-4 py-2 text-destructive hover:bg-destructive/5">
        Avbestill
      </button>
    );
  }
  return (
    <form action={cancelMyBooking} className="flex flex-wrap items-center gap-2" role="group" aria-label="Avbestill timen">
      <input type="hidden" name="id" value={id} />
      <span className="text-foreground/80">Avbestille timen?{refund ? ` ${refund}` : ""}</span>
      <Yes />
      <button type="button" onClick={() => setAsking(false)} className="rounded-full border px-4 py-2 hover:bg-secondary">
        Nei
      </button>
    </form>
  );
}
