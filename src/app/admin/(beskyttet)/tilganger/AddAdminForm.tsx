"use client";

import { useActionState, useEffect, useRef } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GIVEN_ROLES } from "@/lib/auth/roles";
import { addAdminAction } from "./actions";

export default function AddAdminForm() {
  const [state, action, pending] = useActionState(addAdminAction, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.added) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="glass-kort rounded-[22px] p-5">
      <label htmlFor="email" className="font-medium">Gi tilgang til admin</label>
      <p className="mt-1 text-sm text-foreground/70">
        Personen får en e-post med lenke til innloggingen, og logger inn med Google eller en kode på e-post. Rollen sier hva de får se og endre.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          id="email"
          name="email"
          type="email"
          required
          placeholder="navn@firma.no"
          className="h-10 flex-1 rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <label className="sr-only" htmlFor="role">
          Rolle
        </label>
        <select id="role" name="role" defaultValue="ansatt" className="h-10 rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
          {GIVEN_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={pending} className="rounded-full">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Gi tilgang
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>
      )}
      {state.added && (
        <p role="status" className="mt-3 text-sm text-ok">
          {state.added} har fått tilgang og en e-post med lenke til innloggingen.
        </p>
      )}
    </form>
  );
}
