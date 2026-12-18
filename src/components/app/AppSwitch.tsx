"use client";

import { ArrowLeftRight } from "lucide-react";
import { haptic, tellApp } from "./bridge";

/**
 * In the Tuli app: back to its list of businesses, as the last item under «Mer» in the menu at the
 * bottom (the admin's MobileTabs, drift's DriftTabs). It was an arrow at the left of the header, but
 * it looked like «back to the page before» and took you out of the business (Ryan 2026-12-01). Shown
 * only when the page knows it is in the app (TuliMobil in the user agent, src/lib/app/pass.ts).
 */
export default function AppSwitch({ onDone }: { onDone?: () => void }) {
  return (
    <li>
      <button
        type="button"
        onPointerDown={() => haptic("lett")}
        onClick={() => {
          onDone?.();
          tellApp({ tuli: "bedrifter" });
        }}
        className="flex w-full flex-col items-center gap-1.5 rounded-2xl py-1 text-center"
      >
        <span className="meny-ikon grid h-12 w-12 place-items-center rounded-2xl">
          <ArrowLeftRight className="h-[22px] w-[22px]" aria-hidden />
        </span>
        <span className="w-full truncate px-0.5 text-[11px] font-medium text-foreground/80">Bytt bedrift</span>
      </button>
    </li>
  );
}
