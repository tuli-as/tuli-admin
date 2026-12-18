"use client";

import { useState } from "react";
import Link from "@/components/admin/Link";
import { CheckCircle2, ChevronDown, Circle, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";
import ProgressRing from "@/components/admin/ProgressRing";
import { DESKTOP_NOTE, desktopOnly } from "./desktop-only";

// «Kom i gang» on Hjem (Ryan 2026-11-28): a ring with how far the business has come, the next step with
// the yellow button, and all the steps behind «Se alle stegene». GettingStarted.tsx works out the steps.
// A step whose page is for a larger screen says so on phones and tablets, before the tap (simulering
// 2026-11-29: four of seven steps ended at «Bruk en større skjerm»).

export interface StartStep {
  done: boolean;
  label: string;
  href: string;
}

export default function StartCard({ steps }: { steps: StartStep[] }) {
  const [open, setOpen] = useState(false);
  const done = steps.filter((x) => x.done).length;
  const next = steps.find((x) => !x.done)!;

  return (
    <section aria-labelledby="kom-i-gang" className="glass-kort relative mb-3 rounded-[22px] px-4 py-3.5 md:px-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <ProgressRing done={done} of={steps.length} label="Kom i gang" id="fremdrift-start" />

        <div className="min-w-0 flex-[1_1_14rem]">
          <h2 id="kom-i-gang" className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">
            Kom i gang
          </h2>
          <p className="mt-0.5 truncate font-semibold">{next.label}</p>
          {desktopOnly(next.href) && <DesktopNote />}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="kom-i-gang-steg"
            className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {open ? "Skjul stegene" : `Se alle ${steps.length} stegene`}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-180")} aria-hidden />
          </button>
        </div>

        <Link href={next.href} className="knapp knapp-gul shrink-0 bg-[#FFEC9E] px-5 py-2.5 text-sm font-medium text-[#3d3200]">
          Gjør det nå →
        </Link>
      </div>

      <div id="kom-i-gang-steg" inert={!open} className={cn("grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          <ol className="mt-3 grid gap-x-6 border-t border-foreground/[0.06] pt-2 text-sm sm:grid-cols-2">
            {steps.map((x) => (
              <li key={x.label}>
                <Link href={x.href} className={cn("flex items-center gap-2.5 rounded-lg py-1.5", x.done ? "text-muted-foreground line-through hover:text-foreground" : "hover:text-primary")}>
                  {x.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-label="Gjort" /> : <Circle className="h-4 w-4 shrink-0 text-foreground/35" aria-label="Ikke gjort" />}
                  <span className="min-w-0">
                    {x.label}
                    {!x.done && desktopOnly(x.href) && <DesktopNote />}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** «Gjøres på PC eller nettbrett», only where the page shows «Bruk en større skjerm» (below lg) */
function DesktopNote() {
  return (
    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground no-underline lg:hidden">
      <Monitor className="h-3 w-3 shrink-0" aria-hidden /> {DESKTOP_NOTE}
    </span>
  );
}
