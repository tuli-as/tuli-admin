"use client";

import { useActionState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { resizeAdminBooking } from "../../actions";

// «−15 min» and «+15 min» on a booking (a clinic, 2026-11-30: «kunne utvide behandlingene selv med feks 15 min ekstra
// eller fjerne 15 min»). The start stays; the database says no when something else is booked right after.
// One small form per button, so the change travels as a hidden field and not as the button's own value.

export default function ResizeBooking({ id, length }: { id: number; length: number }) {
  const [state, action, pending] = useActionState(resizeAdminBooking, {});
  const button = "inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-4 text-sm hover:bg-secondary disabled:opacity-50";
  const step = (delta: number, label: string, icon: React.ReactNode, disabled = false) => (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="delta" value={delta} />
      <button type="submit" disabled={pending || disabled} className={button} aria-label={label}>
        {icon} 15 min
      </button>
    </form>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-medium">{length} min</span>
      {step(-15, "15 minutter kortere", <Minus className="h-4 w-4" aria-hidden />, length <= 15)}
      {step(15, "15 minutter lengre", <Plus className="h-4 w-4" aria-hidden />)}
      {pending && <Loader2 className="h-4 w-4 animate-spin text-foreground/60" aria-hidden />}
      <span role="status" aria-live="polite" className="text-sm">
        {state.error ? <span className="text-destructive">{state.error}</span> : state.ok ? <span className="text-ok">{state.ok}</span> : null}
      </span>
    </div>
  );
}
