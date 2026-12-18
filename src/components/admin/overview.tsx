import Link from "@/components/admin/Link";
import { ArrowRight, Check } from "lucide-react";
import type { Package } from "lucide-react";
import { cn } from "@/lib/utils";

// The pieces of the overview pages in the admin (Ryan 2026-11-24): Salg, Studio, Markedsføring and
// Statistikk, made like Nettside. What needs someone now, a card per part with one real fact, and what
// is set up. Server components; the numbers come from each page.

type Icon = typeof Package;

/** What needs someone now, each a link to where it is done; none: all is well (glass, as Salg, 2026-11-29) */
export function AttentionBox({ items, calm }: { items: { href: string; text: string }[]; calm: string }) {
  const any = items.length > 0;
  return (
    <section aria-labelledby="na" className="glass-kort rounded-[22px] p-5 md:p-6">
      <p className={cn("flex items-center gap-2 text-sm font-medium", any ? "text-warn" : "text-ok")}>
        {any ? <span className="h-2 w-2 rounded-full bg-warn" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
        {any ? "Venter på dere" : "Alt er i rute"}
      </p>
      <h2 id="na" className="mt-1.5 text-xl">
        {any ? (items.length === 1 ? "Én ting venter på dere" : `${items.length} ting venter på dere`) : "Ingenting venter på dere"}
      </h2>
      {any ? (
        <ul className="mt-3 space-y-1.5">
          {items.map((x) => (
            <li key={x.href + x.text}>
              <Link href={x.href} className="group flex items-center justify-between gap-3 rounded-xl bg-[#fdebd6]/55 px-3 py-2 text-sm transition-colors hover:bg-[#fdebd6]">
                <span>{x.text}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#8a4210] transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-foreground/70">{calm}</p>
      )}
    </section>
  );
}

/** A few headline numbers, each on its own glass, with a note under them */
export function Figures({ label, items, note }: { label: string; items: { label: string; value: string }[]; note?: React.ReactNode }) {
  return (
    <section aria-label={label}>
      <dl className={cn("grid gap-3", items.length >= 4 ? "grid-cols-2 lg:grid-cols-4" : items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {items.map((x) => (
          <div key={x.label} className="glass-kort rounded-[20px] px-5 py-4">
            <dt className="text-xs text-muted-foreground">{x.label}</dt>
            <dd className="mt-1 stat-number text-3xl leading-tight">{x.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-2 px-1 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

export interface OverviewPart {
  href: string;
  icon: Icon;
  title: string;
  text: string;
  /** One real fact about it («3 til sending»), or what to do («Be om tilgang») */
  fact: string;
  /** The fact needs someone (shown in the warning colour) */
  attention?: boolean;
  /** Its colour, background and icon; missing = the next in TONES */
  tone?: [string, string];
}

/** The colours of the cards, one after the other, as the functions' on Oversikt (functions-meta.tsx) */
const TONES: [string, string][] = [
  ["#DCEBDD", "#1F5A3F"],
  ["#DCEBFA", "#1B4F8A"],
  ["#FCEBD9", "#8A4B12"],
  ["#F6D5E3", "#8A1F4E"],
  ["#EDE6F7", "#5B2E9E"],
  ["#FFF0C2", "#6B4A00"],
  ["#DFF1EE", "#0E5E54"],
];

/** A card per part, each opening its page, each in its own colour */
export function PartCards({ id, title, parts }: { id: string; title: string; parts: OverviewPart[] }) {
  if (!parts.length) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-lg">
        {title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {parts.map(({ href, icon: Icon, title, text, fact, attention, tone }, i) => {
          const [bg, fg] = tone ?? TONES[i % TONES.length];
          return (
            <li key={href}>
              <Link href={href} className="glass-kort hjem-kort group relative flex h-full flex-col overflow-hidden rounded-[22px] p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                <span className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-50 blur-2xl" style={{ backgroundColor: bg }} aria-hidden />
                <span className="relative flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]" style={{ backgroundColor: bg, color: fg }} aria-hidden>
                    <Icon className="h-5 w-5" />
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-foreground/35 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
                </span>
                <span className="relative mt-3 font-semibold">{title}</span>
                <span className="relative mt-0.5 block text-sm text-foreground/65">{text}</span>
                <span className={cn("relative mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-medium", attention ? "text-warn" : "text-muted-foreground")}>
                  <span className={cn("h-1.5 w-1.5 rounded-full", attention ? "bg-warn" : "bg-foreground/25")} aria-hidden />
                  {fact}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export interface SetupItem {
  href: string;
  icon: Icon;
  title: string;
  ok: boolean;
  okText: string;
  notText: string;
}

/** What has to be set up for it to work, and whether it is */
export function SetupCards({ items }: { items: SetupItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="oppsett">
      <h2 id="oppsett" className="mb-3 text-lg">
        Oppsett
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map(({ href, icon: Icon, title, ok, okText, notText }) => (
          <li key={href}>
            <Link href={href} className="glass-kort rounded-[22px] group flex h-full items-center gap-4 p-4 transition-colors hover:border-primary/40">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground" aria-hidden>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{title}</span>
                <span className={cn("mt-0.5 inline-flex items-center gap-1.5 text-sm", ok ? "text-ok" : "text-warn")}>
                  {ok ? <Check className="h-4 w-4" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />}
                  {ok ? okText : notText}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
