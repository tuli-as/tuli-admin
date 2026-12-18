"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createKeyAction } from "./actions";

export default function CreateKeyForm({ scopes }: { scopes: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(createKeyAction, {});
  // Which key was copied: a new key starts as not copied
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copied = Boolean(state.key) && copiedKey === state.key;
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.key) form.current?.reset();
  }, [state]);

  if (!scopes.length) {
    return <p className="glass-kort rounded-[22px] p-5 text-sm text-foreground/70">Det er ingenting her en nøkkel kan få lov til ennå. Slå på timebestilling, butikk eller gavekort først.</p>;
  }

  return (
    <form ref={form} action={action} className="glass-kort rounded-[22px] p-5">
      <label htmlFor="navn" className="font-medium">
        Lag en nøkkel
      </label>
      <p className="mt-1 text-sm text-foreground/70">Nøkkelen vises bare én gang. Den kan aldri gjøre mer enn du selv har tilgang til, og slutter å virke hvis du mister tilgangen.</p>
      <input
        id="navn"
        name="navn"
        required
        maxLength={80}
        placeholder="Claude på kontoret"
        className="mt-4 h-10 w-full rounded-full border bg-background px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
      <fieldset className="mt-4 space-y-2">
        <legend className="text-sm font-medium">Hva den kan gjøre</legend>
        {scopes.map((s) => (
          <label key={s.id} className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="tilgang" value={s.id} defaultChecked={s.id.endsWith(":les")} className="mt-0.5" />
            <span>{s.label}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending} className="mt-4 rounded-full">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
        Lag nøkkel
      </Button>
      {state.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.key && (
        <div role="status" className="mt-4 rounded-2xl border border-ok/30 bg-ok/5 p-4 text-sm">
          <p className="font-medium">«{state.navn}» er laget. Kopier nøkkelen nå: den vises ikke igjen.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-background px-3 py-2 font-mono text-xs">{state.key}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => {
                const key = state.key!;
                navigator.clipboard.writeText(key).then(() => setCopiedKey(key), () => setCopiedKey(null));
              }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Kopiert" : "Kopier"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
