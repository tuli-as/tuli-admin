"use client";

import Link from "@/components/admin/Link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Bell,
  Building2,
  CalendarCheck,
  Clock,
  Gift,
  Inbox,
  MessageCircle,
  Puzzle,
  ShoppingBag,
  Sparkles,
  Star,
  UserPlus,
  type LucideIcon,
  GraduationCap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Varsel, VarselKind, VarselListe } from "@/lib/varsler/types";
import { VARSEL_DAGER } from "@/lib/varsler/types";

// The bell in the header of the admin and of drift (Ryan 2026-11-27): a glass button on the green with the
// number of new notifications, and a list of what has happened lately. The list is fetched in the browser
// (on load, every minute while the tab shows, and when it is opened), so the header never waits for it.
// A notification is read when it is clicked (Ryan 2026-11-28), not when the list opens; unread ones keep
// their dot. «Merk alle som lest» reads them all.

const ICONS: Record<VarselKind, LucideIcon> = {
  ordre: ShoppingBag,
  gavekort: Gift,
  time: CalendarCheck,
  kunde: UserPlus,
  medlem: Star,
  tuli: Sparkles,
  registrering: Building2,
  modul: Puzzle,
  chat: MessageCircle,
  henvendelse: Inbox,
  prøve: Clock,
  kurs: GraduationCap,
};

const REFRESH_MS = 60_000;

const noSubscribe = () => () => {};

const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "Europe/Oslo" });

/** «nå», «5 min siden», «3 t siden», «i går» or the date */
function when(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "nå";
  if (minutes < 60) return `${minutes} min siden`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} t siden`;
  if (hours < 48) return "i går";
  return date.format(new Date(iso));
}

/** The list with what was read here marked read too */
function markRead(l: VarselListe, ids: Set<string>, allAt: number | null): VarselListe {
  const items = l.items.map((v) => (v.read || ids.has(v.id) || (allAt !== null && Date.parse(v.at) <= allAt) ? { ...v, read: true } : v));
  return { items, unread: items.filter((v) => !v.read).length };
}

export default function Varsler({
  hent,
  merkLest,
  compact = false,
}: {
  hent: () => Promise<VarselListe>;
  /** One notification read (its id), or all of them (no id) */
  merkLest: (id?: string) => Promise<void>;
  /** Smaller, for the dark bar at the top on phones */
  compact?: boolean;
}) {
  const [list, setList] = useState<VarselListe | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // Read here but maybe not yet in what the server sends back: kept read in every list fetched after
  const readHere = useRef(new Set<string>());
  const allReadAt = useRef<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const busy = useRef(false);
  // The header has one bell for wide screens and one for phones; the one hidden by CSS fetches nothing
  const root = useRef<HTMLSpanElement>(null);
  const shown = () => {
    const button = root.current?.firstElementChild;
    return !button || button.getClientRects().length > 0;
  };
  const loaded = useRef(false);
  // The menu's ids (Radix useId) can differ between the server and the browser, so the menu is made in
  // the browser only (as the profile in DriftFrame.tsx)
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);

  const withReadHere = useCallback((l: VarselListe) => markRead(l, readHere.current, allReadAt.current), []);

  const refresh = useCallback(async () => {
    if (busy.current || !shown()) return;
    busy.current = true;
    try {
      setList(withReadHere(await hent()));
      setFailed(false);
      loaded.current = true;
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setNow(Date.now());
    }
  }, [hent, withReadHere]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    // The other bell shows when the window gets wider or narrower: it fetches then, once
    const onResize = () => !loaded.current && void refresh();
    window.addEventListener("resize", onResize);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("resize", onResize);
    };
  }, [refresh]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setNow(Date.now());
      void refresh();
    }
  };

  const read = (v: Varsel & { read: boolean }) => {
    if (v.read) return;
    readHere.current.add(v.id);
    setList((l) => (l ? withReadHere(l) : l));
    void merkLest(v.id).catch(() => {});
  };

  const readAll = () => {
    allReadAt.current = Date.now();
    setList((l) => (l ? withReadHere(l) : l));
    void merkLest()
      .catch(() => {})
      .finally(() => void refresh());
  };

  const unread = list?.unread ?? 0;
  const label = unread > 0 ? `Varsler, ${unread} uleste` : "Varsler";
  const trigger = (
    <>
      <Bell className={compact ? "h-[18px] w-[18px]" : "h-[19px] w-[19px]"} aria-hidden />
      {unread > 0 && (
        <span
          className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#F26B3A] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#1d5038]"
          aria-hidden
        >
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </>
  );
  const buttonClass =
    "admin-glass relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white";

  if (!mounted) {
    return (
      <span ref={root} className="contents">
        <button type="button" aria-label={label} className={buttonClass}>
          {trigger}
        </button>
      </span>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <span ref={root} className="contents">
        <DropdownMenuTrigger aria-label={label} className={buttonClass}>
          {trigger}
        </DropdownMenuTrigger>
      </span>
      <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="w-[min(380px,calc(100vw-24px))] rounded-2xl p-0">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <p className="font-semibold">
            Varsler <span className="ml-1 text-xs font-normal text-muted-foreground">siste {VARSEL_DAGER} dager</span>
          </p>
          {unread > 0 && (
            <button type="button" onClick={readAll} className="rounded-full px-2 py-1 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Merk alle som lest
            </button>
          )}
        </div>
        <div className="max-h-[min(460px,calc(100vh-140px))] overflow-y-auto p-1.5">
          {!list && !failed && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Henter varslene …</p>}
          {failed && !list && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Kunne ikke hente varslene. Prøv igjen om litt.</p>}
          {list && list.items.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Ingenting nytt de siste {VARSEL_DAGER} dagene.</p>}
          {list?.items.map((v) => {
            const Icon = ICONS[v.kind] ?? Bell;
            const body = (
              <>
                <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", v.kind === "tuli" ? "bg-[#FFEC9E] text-[#5F4A41]" : "bg-accent text-accent-foreground")} aria-hidden>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate text-sm", v.read ? "font-medium text-foreground/80" : "font-semibold")}>{v.title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{when(v.at, now)}</span>
                  </span>
                  {v.text && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted-foreground">{v.text}</span>}
                </span>
                {!v.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#F26B3A]" aria-label="Ulest" />}
              </>
            );
            const rowClass = cn("flex cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5", !v.read && "bg-accent/40");
            return v.href ? (
              <DropdownMenuItem key={v.id} asChild className={rowClass} onSelect={() => read(v)}>
                <Link href={v.href} target={v.external ? "_blank" : undefined}>
                  {body}
                </Link>
              </DropdownMenuItem>
            ) : (
              // Nowhere to go: clicking reads it, and the list stays open
              <DropdownMenuItem
                key={v.id}
                className={rowClass}
                onSelect={(e) => {
                  e.preventDefault();
                  read(v);
                }}
              >
                {body}
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
