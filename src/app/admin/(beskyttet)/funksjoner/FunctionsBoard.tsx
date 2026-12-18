"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "@/components/admin/Link";
import {
  ArrowRight,
  EyeOff,
  MessageSquare,
  MonitorPlay,
  Share2,
  ChevronDown,
  ChevronRight,
  Eye,
  Lightbulb,
  ExternalLink,
  Loader2,
  Package,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MODULE_RULES, SELF_SERVE_MODULES, type ON_REQUEST_MODULES } from "@/lib/tenant/industry";
import { pluginAskCard } from "@/plugins/admin";
import { PLUGIN_ACCESS } from "@/plugins/registry";
import type { TenantModules } from "@/lib/tenant/types";
import ActionForm from "@/components/admin/ActionForm";
import { inputClass } from "@/components/admin/form-styles";
import { requestModuleAction, setSiteVisibleAction, toggleModuleAction } from "./actions";
import { guideFor, type Guide } from "./guides";
import { isReady, progress, readyItems, type Readiness, type ReadyItem } from "./readiness";
import Checklist from "./Checklist";
import { namedFn, Tile, type Fn, type SelfServe } from "./functions-meta";

type OnRequest = (typeof ON_REQUEST_MODULES)[number];

const OWN_GROUPS: { title: string; text: string; ids: SelfServe[] }[] = [
  { title: "Nettside", text: "Forsiden, Om oss og kontakt er alltid med. Legg til mer innhold her.", ids: ["pages", "blog"] },
  { title: "Salg", text: "Alt dere selger, samlet under Salg i menyen.", ids: ["shop", "giftCards", "discountCodes"] },
  { title: "Timebestilling og kurs", text: "La kundene bestille time eller melde seg på kurs selv.", ids: ["booking", "treatments", "courses"] },
  { title: "Kunder og markedsføring", text: "Hold på kundene dere har, og nå dem igjen.", ids: ["club", "campaigns", "newsletter"] },
  { title: "Rapporter", text: "Tallene regnskapet trenger.", ids: ["vatReport"] },
];

/** Plugins that are in none of the groups above (made with the SDK, docs/plugins.md phase 6); none today */
const OTHERS = SELF_SERVE_MODULES.filter((id) => !OWN_GROUPS.some((g) => g.ids.includes(id)));
const GROUPS = OTHERS.length ? [...OWN_GROUPS, { title: "Fra andre", text: "Funksjoner laget av andre enn Tuli.", ids: [...OTHERS] }] : OWN_GROUPS;

const preview = (path: string) => `/api/forhandsvisning?sti=${encodeURIComponent(path)}`;


/** A switch that is saved when it is flipped */
function Switch({ label, on, busy, disabled, onChange }: { label: string; on: boolean; busy: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${label}: ${on ? "på" : "av"}`}
      aria-busy={busy}
      disabled={disabled || busy}
      onClick={(event) => {
        event.stopPropagation();
        onChange(!on);
      }}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed",
        on ? "bg-primary shadow-[inset_0_1px_2px_rgb(0_0_0/0.15)]" : "bg-foreground/15 shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]",
        disabled && !busy && "opacity-50"
      )}
    >
      <span className={cn("absolute left-0.5 top-0.5 grid h-6 w-6 place-items-center rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.2)] transition-transform duration-200 motion-reduce:transition-none", on && "translate-x-5")}>
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground/50" aria-hidden />}
      </span>
    </button>
  );
}

/** On or off in a row: a label, not a control (the switch is on the right). On but not ready shows how far it is. */
function Status({ on, hidden, items }: { on: boolean; hidden: boolean; items: ReadyItem[] }) {
  const p = progress(items);
  if (on && hidden)
    return (
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#e3eefb] px-2.5 py-1 text-xs font-medium text-[#2f62a3]">
        <EyeOff className="h-3 w-3" aria-hidden /> På · skjult
      </span>
    );
  if (on && !p.ready)
    return (
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#fdebd6] px-2.5 py-1 text-xs font-medium text-[#b0621a]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#d9731f]" aria-hidden /> På · {p.done} av {p.of} klart
      </span>
    );
  return (
    <span className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", on ? "bg-ok-soft text-ok" : "bg-foreground/[0.06] text-foreground/55")}>
      <span className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-ok" : "bg-foreground/30")} aria-hidden /> {on ? "På" : "Av"}
    </span>
  );
}

export interface RequestState {
  module: OnRequest;
  on: boolean;
  /** When the business asked, in plain words («22. november»), or null */
  asked: string | null;
}

type Chosen = { kind: "fn"; id: SelfServe } | { kind: "request"; id: OnRequest } | { kind: "coming"; id: string };
type Filter = "alle" | "pa" | "av";
/** The group shown: all, one of GROUPS by title, those set up with Tuli, or what is coming */
type Category = "alle" | "tuli" | "kommer" | string;

/** What is coming (Ryan 2026-11-28): shown so the businesses know, never switched on. Only what Tuli plans. */
const COMING: { id: string; title: string; text: string; icon: typeof Package; tone: [string, string] }[] = [
  { id: "sms", title: "SMS til kundene", text: "Påminnelser, bekreftelser og tilbud på SMS, i tillegg til e-post.", icon: MessageSquare, tone: ["#DCEBFA", "#1B4F8A"] },
  { id: "some", title: "Markedsføring i sosiale medier", text: "Lag innlegg til Instagram og Facebook fra varene, tjenestene og kampanjene dere har.", icon: Share2, tone: ["#F6D5E3", "#8A1F4E"] },
  { id: "digitale-kurs", title: "Digitale kurs", text: "Selg kurs på video som kundene ser når det passer dem.", icon: MonitorPlay, tone: ["#FCEBD9", "#8A4B12"] },
];

/**
 * Oversikt, the functions (Ryan 2026-11-28, made over from the cards of 2026-11-22, which were hard to
 * take in): the same look as Hjem. At the top how many are on and a filter (all, on, off); on the left
 * the functions in their groups as short rows with a switch each, saved at once; on the right the chosen
 * function: what it does, what it adds to the admin and to the website, and where to go next. Kasse and
 * journal are asked for, and set up by Tuli. Only on larger screens (desktop-only.ts).
 */
export default function FunctionsBoard({
  initial,
  initialHidden = [],
  requests,
  ready,
  builder = true,
  services,
}: {
  initial: TenantModules;
  /** Functions that are on but hidden from the visitors (settings.hiddenOnSite) */
  initialHidden?: string[];
  requests: RequestState[];
  /** What is in place for each function (readiness.ts) */
  ready: Readiness;
  /** The website is made in the builder, so Mine sider and Blogg stand under Nettside in the menu (not for sites Tuli made by hand) */
  builder?: boolean;
  /** «Tjenester» for a salon, «Behandlinger» for a clinic (src/lib/tenant/words.ts) */
  services?: string;
}) {
  const [modules, setModules] = useState(initial);
  // The treatments named the business's way
  const fn = (id: SelfServe): Fn => namedFn(id, services);

  const [busy, setBusy] = useState<SelfServe | null>(null);
  const [hidden, setHidden] = useState<string[]>(initialHidden);
  const [showing, setShowing] = useState<SelfServe | null>(null);
  const [error, setError] = useState<{ id: SelfServe; text: string } | null>(null);
  const [, start] = useTransition();
  const ids = GROUPS.flatMap((g) => g.ids);
  const onCount = ids.filter((id) => modules[id]).length;
  const [filter, setFilter] = useState<Filter>("alle");
  const [chosen, setChosen] = useState<Chosen>(() => ({ kind: "fn", id: ids.find((id) => initial[id]) ?? ids[0] }));

  // A link to one function (/admin/funksjoner/alle#journal) chooses it
  useEffect(() => {
    const pick = () => {
      const hash = window.location.hash.slice(1);
      if ((ids as string[]).includes(hash)) setChosen({ kind: "fn", id: hash as SelfServe });
      else if (requests.some((r) => r.module === hash)) setChosen({ kind: "request", id: hash as OnRequest });
    };
    const frame = requestAnimationFrame(pick);
    window.addEventListener("hashchange", pick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", pick);
    };
    // Once: the list of functions does not change while the page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setVisible = (id: SelfServe, visible: boolean) => {
    setShowing(id);
    setError(null);
    start(async () => {
      try {
        const r = await setSiteVisibleAction(id, visible);
        if (r.hidden) setHidden(r.hidden);
        else setError({ id, text: r.error ?? "Kunne ikke lagre." });
      } catch {
        setError({ id, text: "Kunne ikke lagre. Prøv igjen." });
      } finally {
        setShowing(null);
      }
    });
  };

  const toggle = (id: SelfServe, on: boolean) => {
    setBusy(id);
    setError(null);
    setChosen({ kind: "fn", id });
    start(async () => {
      try {
        const r = await toggleModuleAction(id, on);
        if (r.modules) setModules(r.modules);
        else setError({ id, text: r.error ?? "Kunne ikke lagre." });
      } catch {
        setError({ id, text: "Kunne ikke lagre. Prøv igjen." });
      } finally {
        setBusy(null);
      }
    });
  };

  const [category, setCategory] = useState<Category>("alle");
  const shows = (on: boolean) => filter === "alle" || (filter === "pa" ? on : !on);
  const groups = GROUPS.filter((g) => category === "alle" || category === g.title)
    .map((g) => ({ ...g, ids: g.ids.filter((id) => shows(Boolean(modules[id]))) }))
    .filter((g) => g.ids.length > 0);
  const asks = category === "alle" || category === "tuli" ? requests.filter((r) => shows(r.on)) : [];
  const coming = (category === "alle" || category === "kommer") && filter === "alle" ? COMING : [];
  const chip = (value: Category, label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setCategory(value)}
      aria-pressed={category === value}
      className={cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", category === value ? "bg-foreground text-background shadow-sm" : "glass-rad text-foreground/70 hover:text-foreground")}
    >
      {label}
    </button>
  );
  const segment = (value: Filter, label: string, n: number) => (
    <button
      type="button"
      onClick={() => setFilter(value)}
      aria-pressed={filter === value}
      className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", filter === value ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/70 hover:text-foreground")}
    >
      {label} <span className={cn("ml-0.5 tabular-nums", filter === value ? "text-primary-foreground/75" : "text-foreground/45")}>{n}</span>
    </button>
  );

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/funksjoner" className="mb-2 flex w-fit text-sm text-muted-foreground hover:text-foreground">
            ← Oversikt
          </Link>
          <p className="glass-pille inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium text-foreground/70" aria-live="polite">
            <span className="flex gap-0.5" aria-hidden>
              {ids.map((id) => (
                <span key={id} className={cn("h-1.5 w-1.5 rounded-full transition-colors", modules[id] ? "bg-primary" : "bg-foreground/15")} />
              ))}
            </span>
            {onCount} av {ids.length} funksjoner er på
          </p>
          <h1 className="mt-3 text-3xl md:text-[40px] md:leading-[1.05]">Alle funksjoner</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Velg en funksjon for å se hva den gjør og slå den på eller av. Ingenting slettes når dere slår noe av.</p>
        </div>
        <div className="glass-rad flex rounded-full p-1" role="group" aria-label="Vis">
          {segment("alle", "Alle", ids.length + requests.length)}
          {segment("pa", "På", onCount + requests.filter((r) => r.on).length)}
          {segment("av", "Av", ids.length - onCount + requests.filter((r) => !r.on).length)}
        </div>
      </header>

      {/* The groups as filters (Ryan 2026-11-28) */}
      <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Velg gruppe">
        {chip("alle", "Alle")}
        {GROUPS.map((g) => chip(g.title, g.title))}
        {requests.length > 0 && chip("tuli", "Sammen med Tuli")}
        {chip("kommer", `Kommer snart · ${COMING.length}`)}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`gruppe-${group.title}`} className="glass-kort overflow-hidden rounded-[22px]">
              <div className="px-5 pb-1.5 pt-4">
                <h2 id={`gruppe-${group.title}`} className="text-[15px]">
                  {group.title}
                </h2>
                <p className="truncate text-xs text-muted-foreground">{group.text}</p>
              </div>
              <ul className="px-2 pb-2">
                {group.ids.map((id) => {
                  const f = fn(id);
                  const on = Boolean(modules[id]);
                  const picked = chosen.kind === "fn" && chosen.id === id;
                  return (
                    <li key={id} id={id} className="scroll-mt-6">
                      {/* A row opens the function on the right; it is switched on and off there (Ryan 2026-11-28:
                          a switch in the row made a click on it look like it switched) */}
                      <button
                        type="button"
                        onClick={() => setChosen({ kind: "fn", id })}
                        aria-pressed={picked}
                        className={cn("group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", picked ? "bg-white shadow-[inset_0_0_0_1.5px_rgb(40_115_81/0.35),0_6px_16px_-10px_rgb(20_40_30/0.4)]" : "hover:bg-white/60")}
                      >
                        <Tile icon={f.icon} tone={f.tone} dim={!on} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{f.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{f.text}</span>
                        </span>
                        <Status on={on} hidden={hidden.includes(id)} items={readyItems(id, ready, modules, services)} />
                        <ChevronRight className={cn("h-4 w-4 shrink-0 transition-[transform,color]", picked ? "translate-x-0.5 text-primary" : "text-foreground/25 group-hover:translate-x-0.5 group-hover:text-foreground/50")} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {asks.length > 0 && (
            <section aria-labelledby="gruppe-tuli" className="glass-kort overflow-hidden rounded-[22px]">
              <div className="px-5 pb-1.5 pt-4">
                <h2 id="gruppe-tuli" className="text-[15px]">
                  Settes opp sammen med Tuli
                </h2>
                <p className="truncate text-xs text-muted-foreground">Krever utstyr eller avtaler, så vi gjør det sammen med dere.</p>
              </div>
              <ul className="px-2 pb-2">
                {asks.map((r) => {
                  const f = pluginAskCard(r.module)!;
                  const picked = chosen.kind === "request" && chosen.id === r.module;
                  return (
                    <li key={r.module} id={r.module} className="scroll-mt-6">
                      <button
                        type="button"
                        onClick={() => setChosen({ kind: "request", id: r.module })}
                        aria-pressed={picked}
                        className={cn("group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", picked ? "bg-white shadow-[inset_0_0_0_1.5px_rgb(40_115_81/0.35),0_6px_16px_-10px_rgb(20_40_30/0.4)]" : "hover:bg-white/60")}
                      >
                        <Tile icon={f.icon} tone={f.tone} dim={!r.on} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{f.label}</span>
                          <span className="block truncate text-xs text-muted-foreground">{f.text}</span>
                        </span>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", r.on ? "bg-ok-soft text-ok" : r.asked ? "bg-[#fdebd6] text-[#b0621a]" : "bg-foreground/[0.06] text-foreground/60")}>
                          {r.on ? "På" : r.asked ? "Venter på Tuli" : "På forespørsel"}
                        </span>
                        <ChevronRight className={cn("h-4 w-4 shrink-0", picked ? "text-primary" : "text-foreground/25")} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {coming.length > 0 && (
            <section aria-labelledby="gruppe-kommer" className="glass-kort overflow-hidden rounded-[22px]">
              <div className="px-5 pb-1.5 pt-4">
                <h2 id="gruppe-kommer" className="text-[15px]">
                  Kommer snart
                </h2>
                <p className="truncate text-xs text-muted-foreground">Det vi jobber med nå. Det kommer her når det er klart.</p>
              </div>
              <ul className="px-2 pb-2">
                {coming.map((c) => {
                  const picked = chosen.kind === "coming" && chosen.id === c.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => setChosen({ kind: "coming", id: c.id })}
                        aria-pressed={picked}
                        className={cn("group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", picked ? "bg-white shadow-[inset_0_0_0_1.5px_rgb(40_115_81/0.35),0_6px_16px_-10px_rgb(20_40_30/0.4)]" : "hover:bg-white/60")}
                      >
                        <Tile icon={c.icon} tone={c.tone} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{c.text}</span>
                        </span>
                        <span className="shrink-0 rounded-full bg-[#FFEC9E] px-2.5 py-1 text-xs font-medium text-[#5c4a00]">Kommer</span>
                        <ChevronRight className={cn("h-4 w-4 shrink-0", picked ? "text-primary" : "text-foreground/25")} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {groups.length === 0 && asks.length === 0 && coming.length === 0 && (
            <p className="glass-kort rounded-[22px] px-5 py-8 text-center text-sm text-muted-foreground">{filter === "pa" ? "Ingen funksjoner er på ennå." : "Alt er på."}</p>
          )}
        </div>

        {/* The chosen function, beside the list while it scrolls */}
        <aside className="glass-kort rounded-[22px] p-5 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]" aria-live="polite">
          {chosen.kind === "fn" ? (
            <FunctionDetail
              key={chosen.id}
              f={fn(chosen.id)}
              made={PLUGIN_ACCESS[chosen.id]}
              guide={guideFor(chosen.id, services)}
              items={readyItems(chosen.id, ready, modules, services)}
              on={Boolean(modules[chosen.id])}
              busy={busy === chosen.id}
              builder={builder}
              error={error?.id === chosen.id ? error.text : null}
              locked={(() => {
                const needs = (MODULE_RULES.needs as Record<string, SelfServe | undefined>)[chosen.id];
                return needs && !modules[needs] ? fn(needs).label : null;
              })()}
              kept={chosen.id === MODULE_RULES.follows.booking && Boolean(modules.booking)}
              onToggle={(next) => toggle(chosen.id, next)}
              visible={!hidden.includes(chosen.id)}
              showing={showing === chosen.id}
              onVisible={(next) => setVisible(chosen.id, next)}
            />
          ) : chosen.kind === "request" ? (
            <RequestDetail r={requests.find((x) => x.module === chosen.id)!} />
          ) : (
            <ComingDetail c={COMING.find((x) => x.id === chosen.id)!} />
          )}
        </aside>
      </div>
    </div>
  );
}

function FunctionDetail({
  f,
  made,
  guide,
  items,
  on,
  busy,
  builder,
  error,
  locked,
  kept,
  onToggle,
  visible,
  showing,
  onVisible,
}: {
  f: Fn;
  /** Who made it and what it gets access to, for a plugin made with the SDK (not Tuli's own) */
  made?: { publisher: string; labels: readonly string[] };
  guide: Guide;
  /** What must be in place before the customers can use it */
  items: ReadyItem[];
  on: boolean;
  busy: boolean;
  builder: boolean;
  error: string | null;
  /** The function that must be on first, by name */
  locked: string | null;
  /** Follows booking, and stays on while booking is */
  kept: boolean;
  onToggle: (on: boolean) => void;
  /** Shown to the visitors (not in settings.hiddenOnSite) */
  visible: boolean;
  showing: boolean;
  onVisible: (visible: boolean) => void;
}) {
  return (
    <div>
      <div className="flex items-start gap-4">
        <Tile icon={f.icon} tone={f.tone} dim={!on} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl">{f.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-foreground/80">{f.text}</p>
          {f.title !== f.label && <p className="mt-1.5 text-xs text-muted-foreground">Heter «{f.label}» i menyen</p>}
        </div>
      </div>

      {/* Before the switch, so the owner has seen it when it is switched on */}
      {made && (
        <div className="glass-rad mt-5 rounded-2xl px-4 py-3 text-sm">
          <p className="font-semibold">Laget av {made.publisher}</p>
          {made.labels.length > 0 ? (
            <>
              <p className="mt-1 text-foreground/70">{on ? "Den kan dette hos dere:" : "Når dere slår den på, kan den dette hos dere:"}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-foreground/85">
                {made.labels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-foreground/70">Den ser ikke kundene deres og sender ingenting ut av Tuli.</p>
          )}
        </div>
      )}

      {/* The one place the function is switched on and off */}
      <div className={cn("mt-5 flex items-center justify-between gap-4 rounded-2xl px-4 py-3 transition-colors", on ? "bg-ok-soft" : "glass-rad")}>
        <span className="min-w-0">
          <span className={cn("block font-semibold", on ? "text-ok" : "text-foreground")}>{on ? "Slått på" : "Slått av"}</span>
          <span className="block text-xs text-muted-foreground">
            {locked ? `Slå på ${locked.toLowerCase()} først.` : kept ? "Følger med booking, og er på så lenge booking er på." : on ? (!visible ? "Er i bruk i admin." : items.length === 0 || isReady(items) ? "Er i bruk, i menyen og på nettsiden." : "Er i menyen. Gjør ferdig stegene under, så kan kundene bruke den.") : "Slå på for å ta den i bruk."}
          </span>
        </span>
        <Switch label={f.label} on={on} busy={busy} disabled={Boolean(locked) || kept} onChange={onToggle} />
      </div>

      {/* «Vis for kundene» (Ryan 2026-11-29): build it in peace, and show it when it is ready */}
      {on && !kept && (
        <div className={cn("mt-2 flex items-center justify-between gap-4 rounded-2xl px-4 py-3 transition-colors", visible ? "glass-rad" : "bg-[#e3eefb]/70")}>
          <span className="min-w-0">
            <span className={cn("flex items-center gap-1.5 font-semibold", !visible && "text-[#2f62a3]")}>
              {visible ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
              {visible ? "Synlig for kundene" : "Skjult for kundene"}
            </span>
            <span className="block text-xs text-muted-foreground">
              {visible ? "Kundene ser den i menyen og på nettsiden." : "Dere kan bygge den i ro. Bare dere ser den, i forhåndsvisningen."}
              {f.view && (
                <>
                  {" "}
                  <a href={preview(f.view)} target="_blank" rel="noopener" className="font-medium text-primary underline-offset-2 hover:underline">
                    Forhåndsvis
                  </a>
                </>
              )}
            </span>
          </span>
          <Switch label="Synlig for kundene" on={visible} busy={showing} onChange={onVisible} />
        </div>
      )}

      {/* Right under the switch: what is missing, then how it works, so someone new sees it first */}
      {items.length > 0 && <Checklist items={items} on={on} />}
      <HowItWorks guide={guide} />

      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{on ? "Dette har dere" : "Dette får dere"}</p>
      <dl className="mt-2 space-y-2 text-sm">
        <div className="glass-rad flex gap-3 rounded-xl px-3.5 py-2.5">
          <dt className="w-20 shrink-0 text-muted-foreground">I admin</dt>
          <dd>{builder ? f.menu : f.menu.replace(", under Nettside", "")}</dd>
        </div>
        {f.site && (
          <div className="glass-rad flex gap-3 rounded-xl px-3.5 py-2.5">
            <dt className="w-20 shrink-0 text-muted-foreground">Nettsiden</dt>
            <dd>{f.site}</dd>
          </div>
        )}
      </dl>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {on && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link href={f.open.href} className="knapp knapp-bla bg-primary text-primary-foreground">
            {f.open.label} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          {f.view && (
            <a href={preview(f.view)} target="_blank" rel="noopener" className="glass-rad inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium">
              Se på nettsiden <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * «Slik fungerer det» (Ryan 2026-11-28): for a business that is new here, the steps to get the function
 * working (each with the page where it is done), what the customers see, and what is good to know.
 */
function HowItWorks({ guide }: { guide: Guide }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="slik-fungerer-det"
        className="glass-rad flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e3eefb] text-[#2f62a3]" aria-hidden>
          <Lightbulb className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Slik fungerer det</span>
          <span className="block text-xs text-muted-foreground">Hva dere gjør, og hva kundene ser</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-foreground/50 transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>

      <div id="slik-fungerer-det" inert={!open} className={cn("grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-5 px-1 pb-2 pt-4">
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Slik kommer dere i gang</h3>
              <ol className="mt-2.5 space-y-2.5">
                {guide.steps.map((step, i) => (
                  <li key={step.text} className="flex gap-3 text-sm">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary" aria-hidden>
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 pt-0.5 leading-snug">
                      {step.text}
                      {step.href && (
                        <>
                          {" "}
                          <Link href={step.href} className="inline-flex items-center gap-0.5 whitespace-nowrap font-medium text-primary hover:underline">
                            Gå dit <ArrowRight className="h-3 w-3" aria-hidden />
                          </Link>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-2xl bg-[#e3eefb]/60 px-4 py-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#2f62a3]">
                <Eye className="h-3.5 w-3.5" aria-hidden /> Slik ser kundene det
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">{guide.customers}</p>
            </section>

            {guide.tips && guide.tips.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Godt å vite</h3>
                <ul className="mt-2 space-y-1.5">
                  {guide.tips.map((tip) => (
                    <li key={tip} className="flex gap-2 text-sm leading-snug text-foreground/80">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#FEB305]" aria-hidden />
                      {tip}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ComingDetail({ c }: { c: (typeof COMING)[number] }) {
  return (
    <div>
      <div className="flex items-start gap-4">
        <Tile icon={c.icon} tone={c.tone} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl">{c.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-foreground/80">{c.text}</p>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#FFEC9E]/60 px-4 py-3 text-sm text-[#5c4a00]">
        <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
        <span>Kommer snart. Den dukker opp her, og kan slås på som de andre, når den er klar.</span>
      </div>
    </div>
  );
}

function RequestDetail({ r }: { r: RequestState }) {
  const f = pluginAskCard(r.module)!;
  return (
    <div>
      <div className="flex items-start gap-4">
        <Tile icon={f.icon} tone={f.tone} dim={!r.on} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl">{f.label}</h2>
          <p className={cn("mt-0.5 flex items-center gap-1.5 text-xs font-medium", r.on ? "text-ok" : "text-muted-foreground")}>
            <span className={cn("h-1.5 w-1.5 rounded-full", r.on ? "bg-ok" : "bg-foreground/30")} aria-hidden />
            {r.on ? "På" : r.asked ? "Venter på Tuli" : "Settes opp sammen med Tuli"}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-foreground/80">{f.text}</p>
      <div className="mt-5">
        {r.on ? (
          <p className="text-sm text-muted-foreground">Er satt opp. Ta kontakt med Tuli for å endre noe.</p>
        ) : r.asked ? (
          <p className="glass-rad rounded-xl px-3.5 py-2.5 text-sm">Dere ba om dette {r.asked}. Tuli tar kontakt.</p>
        ) : (
          <ActionForm action={requestModuleAction} submit="Be om tilgang" variant="yellow" className="space-y-3">
            <input type="hidden" name="module" value={r.module} />
            <textarea name="note" rows={3} maxLength={1000} aria-label="Fortell gjerne litt om hva dere trenger" placeholder="Fortell gjerne litt om hva dere trenger" className={`${inputClass} h-auto py-2`} />
          </ActionForm>
        )}
      </div>
    </div>
  );
}
