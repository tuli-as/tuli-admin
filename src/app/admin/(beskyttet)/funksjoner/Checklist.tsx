import Link from "@/components/admin/Link";
import { ArrowRight, CheckCircle2, Circle, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";
import { progress, type ReadyItem } from "./readiness";
import { DESKTOP_NOTE, desktopOnly } from "../desktop-only";

// What must be in place before the customers can use a function, ticked off (readiness.ts). On Oversikt
// in the card of the chosen function, and at the top of an overview page (Salg, Ryan 2026-11-28).

/** «Før kundene kan bruke den»: what must be in place, ticked off from the business's own data */
export default function Checklist({ items, on, title }: { items: ReadyItem[]; on: boolean; title?: string }) {
  const p = progress(items);
  return (
    <section className={cn("mt-3 rounded-2xl px-4 py-3.5", p.ready ? "bg-ok-soft/70" : "bg-[#fdebd6]/55")} aria-label="Før kundene kan bruke den">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={cn("text-sm font-semibold", p.ready ? "text-ok" : "text-[#8a4210]")}>{p.ready ? "Klar for kundene" : (title ?? (on ? "Før kundene kan bruke den" : "Dette må til"))}</h3>
        {p.of > 0 && (
          <span className={cn("text-xs font-medium tabular-nums", p.ready ? "text-ok" : "text-[#b0621a]")}>
            {p.done} av {p.of} klart
          </span>
        )}
      </div>
      <ul className="mt-2.5 space-y-1.5">
        {items.map((x) => (
          <li key={x.label}>
            <Link href={x.href} className="group flex items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2 text-sm transition-colors hover:bg-white">
              {x.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-label="Klart" />
              ) : (
                <Circle className={cn("h-4 w-4 shrink-0", x.optional ? "text-foreground/30" : "text-[#d9731f]")} aria-label={x.optional ? "Valgfritt" : "Ikke klart"} />
              )}
              <span className={cn("min-w-0 flex-1", x.done && "text-foreground/70")}>
                {x.label}
                {/* Said before the tap on phones: the page shows «Bruk en større skjerm» there */}
                {!x.done && desktopOnly(x.href) && (
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground lg:hidden">
                    <Monitor className="h-3 w-3 shrink-0" aria-hidden /> {DESKTOP_NOTE}
                  </span>
                )}
              </span>
              {!x.done && (
                <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary">
                  Gjør det <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

