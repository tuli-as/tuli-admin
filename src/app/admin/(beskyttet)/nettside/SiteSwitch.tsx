"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleModuleAction } from "../funksjoner/actions";
import { setAboutAction } from "./actions";

/**
 * A page or a function on the website switched on or off from Nettside (Ryan 2026-11-29): saved when it
 * is flipped, as the switches on Oversikt, and the page is drawn again so what follows it shows. «about»
 * is the Om oss page; the others are functions (setModule, with the same rules as on Oversikt).
 */
export default function SiteSwitch({
  id,
  label,
  initial,
  locked,
}: {
  id: string;
  label: string;
  initial: boolean;
  /** Why it cannot be switched here now (Tjenester while booking is on); shown as its title */
  locked?: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, start] = useTransition();
  const flip = () =>
    start(async () => {
      const next = !on;
      setOn(next);
      const error = id === "about" ? await setAboutAction(next) : (await toggleModuleAction(id, next)).error;
      if (error) {
        setOn(!next);
        toast.error(error);
        return;
      }
      toast.success(next ? `${label} er på nettsiden.` : `${label} er tatt bort fra nettsiden. Ingenting er slettet.`);
      router.refresh();
    });
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${label}: ${on ? "på" : "av"}`}
      aria-busy={busy}
      disabled={busy || Boolean(locked)}
      title={locked}
      // Inside a row that opens (a <summary>): the switch flips, the row stays as it is
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        flip();
      }}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60",
        on ? "bg-primary shadow-[inset_0_1px_2px_rgb(0_0_0/0.15)]" : "bg-foreground/15 shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]"
      )}
    >
      <span
        className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none", on && "translate-x-5")}
        aria-hidden
      />
    </button>
  );
}
