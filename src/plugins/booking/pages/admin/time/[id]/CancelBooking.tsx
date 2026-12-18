"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { changeBookingStatus } from "../../actions";

// «Avbestill timen» asks first (simulering 2026-12-01: one tap cancelled at once, with nothing to undo it),
// and asks who cancelled when a fee could follow: a late cancellation the customer phoned in can be charged
// the fee, one the business made never can (it offered «Send gebyr» after the salon itself had cancelled).

function Yes({ label, name, value }: { label: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className="rounded-full bg-destructive px-4 py-2 text-sm text-white hover:bg-destructive/90 disabled:opacity-60"
    >
      {pending ? "Avbestiller …" : label}
    </button>
  );
}

export default function CancelBooking({ id, label, askWho }: { id: number; label: string; askWho: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="rounded-full border px-4 py-2 text-sm text-destructive hover:bg-secondary">
        {label}
      </button>
    );
  }
  return (
    <form action={changeBookingStatus} className="flex w-full flex-wrap items-center gap-2 rounded-2xl border border-destructive/30 p-3" role="group" aria-label={label}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value="cancelled" />
      <span className="w-full text-sm text-foreground/80 sm:w-auto">{askWho ? "Hvem avbestiller?" : "Avbestille timen? Kunden får e-post om det."}</span>
      {askWho ? (
        <>
          <Yes label="Kunden ga beskjed" name="hvem" value="kunde" />
          <Yes label="Vi avlyser" name="hvem" value="oss" />
        </>
      ) : (
        <Yes label="Ja, avbestill" />
      )}
      <button type="button" onClick={() => setAsking(false)} className="rounded-full border px-4 py-2 text-sm hover:bg-secondary">
        Nei
      </button>
    </form>
  );
}
