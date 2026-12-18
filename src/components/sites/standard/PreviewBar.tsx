"use client";

import { useSyncExternalStore } from "react";
import { MODULE_LABELS } from "@/lib/tenant/types";

/**
 * Tells the owner that this is the preview: the website with what is being worked on in the builder, as
 * it will be when it is published (Ryan 2026-11-27), or a site that is not published yet. Not shown
 * inside the preview in the admin (an iframe), where the admin says it itself.
 */
// What the owner sees here and the visitors do not (simulering 2026-12-01: with booking hidden, the preview looked
// the same as with it shown, so the owner could not tell what the customers see)
const HIDDEN_NAMES: Record<string, string> = { booking: "Timebestillingen", treatments: "Prislisten", courses: "Kursene", shop: "Nettbutikken", giftCards: "Gavekortene", pages: "Egne sider", blog: "Bloggen", club: "Kundeklubben", newsletter: "Nyhetsbrevet" };

export default function PreviewBar({ published = false, hidden = [] }: { published?: boolean; hidden?: string[] }) {
  // Known only in the browser: false on the server and while the page comes to life
  const show = useSyncExternalStore(
    () => () => {},
    () => window.self === window.top,
    () => false
  );
  if (!show) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-[100] flex justify-center px-4 print:hidden">
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full bg-[#1e1b17] px-5 py-2.5 text-sm text-white shadow-lg">
        <span>{published ? "Forhåndsvisning av utkastet. Slik blir nettsiden når du publiserer; besøkende ser den publiserte." : "Forhåndsvisning. Nettsiden er ikke publisert."}</span>
        {hidden.length > 0 && (
          <span className="text-white/80">
            {hidden.map((m, i) => (i ? (HIDDEN_NAMES[m] ?? MODULE_LABELS[m as keyof typeof MODULE_LABELS] ?? m).toLowerCase() : (HIDDEN_NAMES[m] ?? MODULE_LABELS[m as keyof typeof MODULE_LABELS] ?? m))).join(" og ")}{" "}
            er skjult for kundene. Bare du ser {hidden.length > 1 || hidden[0] === "pages" ? "dem" : "den"}, her.
          </span>
        )}
        <a href="/admin/nettside/rediger" className="font-semibold underline underline-offset-2">
          Til redigering
        </a>
        <a href="/api/forhandsvisning?av=1" className="text-white/70 underline underline-offset-2 hover:text-white">
          Avslutt
        </a>
      </p>
    </div>
  );
}
