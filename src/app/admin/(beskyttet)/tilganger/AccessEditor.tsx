"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AREAS, areasFor, GIVEN_ROLES, type Area, type Role } from "@/lib/auth/roles";
import { HAS_SUBSCRIPTION } from "@/lib/live/rules";
import { cn } from "@/lib/utils";
import { setAccessAction } from "./actions";

/**
 * A person's role under Tilganger (Ryan 2026-11-29), and the areas they may open: the role's own, or
 * some taken away or given. Saved with «Lagre».
 */
export default function AccessEditor({
  email,
  role: initialRole,
  areas: initialAreas,
  custom: initialCustom,
  shown: offered,
}: {
  email: string;
  role: Role;
  areas: Area[];
  custom: boolean;
  /** The areas this business can have (shownAreas in roles.ts); the others keep what they were */
  shown: Area[];
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [custom, setCustom] = useState(initialCustom);
  const [areas, setAreas] = useState<Area[]>(initialAreas);
  const [pending, start] = useTransition();
  const shown = custom ? areas : areasFor(role);
  const changed = role !== initialRole || custom !== initialCustom || (custom && areas.join() !== initialAreas.join());
  const save = () =>
    start(async () => {
      const error = await setAccessAction(email, role, custom ? areas : null);
      if (error) toast.error(error);
      else toast.success("Lagret. Endringen gjelder fra neste side de åpner.");
    });
  return (
    <div className="space-y-3">
      <label className="block max-w-xs">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">Rolle</span>
        <select
          value={role}
          onChange={(e) => {
            const next = e.target.value as Role;
            setRole(next);
            if (!custom) setAreas(areasFor(next));
          }}
          className="h-9 w-full rounded-full border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {GIVEN_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-foreground/60">{GIVEN_ROLES.find((r) => r.id === role)?.text}</span>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={custom}
          onChange={(e) => {
            setCustom(e.target.checked);
            setAreas(areasFor(role));
          }}
          className="h-4 w-4 accent-[var(--primary)]"
        />
        Tilpass hva {email.split("@")[0]} har tilgang til
      </label>

      <fieldset disabled={!custom} className={cn("grid gap-1.5 sm:grid-cols-2", !custom && "opacity-70")}>
        <legend className="sr-only">Områdene</legend>
        {AREAS.filter((a) => a.id !== "abonnement" && offered.includes(a.id)).map((a) => (
          <label key={a.id} className="flex items-start gap-2 rounded-xl bg-white/50 px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={shown.includes(a.id)}
              onChange={(e) => setAreas((list) => (e.target.checked ? [...list, a.id] : list.filter((x) => x !== a.id)))}
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
            <span>
              <span className="block font-medium">{a.label}</span>
              <span className="block text-xs text-foreground/60">{a.text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground">{HAS_SUBSCRIPTION ? "Abonnementet og å slette bedriften" : "Å slette bedriften"} er alltid bare for eieren. Hjem, Oversikt og Min konto har alle.</p>

      <button type="button" onClick={save} disabled={pending || !changed} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} Lagre
      </button>
    </div>
  );
}
