"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import type { FormState } from "@/lib/form-state";
import { inputClass } from "@/components/admin/form-styles";
import { deleteBusinessAction, leaveAction } from "./actions";

const danger = "inline-flex h-10 items-center gap-2 rounded-full bg-danger px-5 text-sm font-semibold text-white disabled:opacity-60";

function Status({ state }: { state: FormState }) {
  return (
    <span role="status" aria-live="polite" className="text-sm text-destructive">
      {state.error}
    </span>
  );
}

/** «Slett bedriften»: the address typed in, and a tick, before anything is deleted */
export function DeleteBusinessForm({ slug, name }: { slug: string; name: string }) {
  const [state, action, pending] = useActionState(deleteBusinessAction, {});
  return (
    <form action={action} className="mt-4 space-y-4">
      <label className="block max-w-sm">
        <span className="mb-1.5 block text-sm font-medium">
          Skriv <strong>{slug}</strong> for å bekrefte
        </span>
        <input name="confirm" autoComplete="off" spellCheck={false} required className={inputClass} />
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="understood" required className="mt-1 h-4 w-4" />
        <span>Jeg forstår at {name} og alle dataene slettes for godt, og ikke kan hentes tilbake.</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={danger}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Slett bedriften og alle data
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

/** «Fjern tilgangen min» for an admin who is not an owner */
export function LeaveForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(leaveAction, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Fjerne tilgangen din til admin for ${name}?`)) e.preventDefault();
      }}
      className="mt-4 flex flex-wrap items-center gap-3"
    >
      <button type="submit" disabled={pending} className={danger}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Fjern tilgangen min
      </button>
      <Status state={state} />
    </form>
  );
}
