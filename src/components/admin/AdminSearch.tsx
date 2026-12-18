"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { matchItems, type SearchItem } from "@/lib/admin/search-index";
import type { DataHit } from "@/app/admin/(beskyttet)/sok-actions";

/**
 * The search at the top of the admin (Ryan 2026-11-29): pages, settings, functions and guides as one
 * types (filtered here), and the business's own products, orders, gift cards and customers from the
 * server a moment after. Opened with the field in the header, ⌘K or Ctrl+K, or «/»; arrows and Enter
 * choose, Esc closes.
 */
export default function AdminSearch({
  items,
  search,
  compact = false,
}: {
  items: SearchItem[];
  search: (query: string) => Promise<DataHit[]>;
  /** On phones: only the icon */
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [data, setData] = useState<DataHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  // ⌘K / Ctrl+K anywhere, and «/» when not typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The data a moment after the typing stops; the answer to an older query is not shown
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let stale = false;
    const t = setTimeout(async () => {
      setBusy(true);
      const hits = await search(q).catch(() => []);
      if (!stale) {
        setData(hits);
        setBusy(false);
      }
    }, 220);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, search]);

  const results = useMemo(() => {
    const q = query.trim();
    const pages = q ? matchItems(items, q, 8) : items.filter((i) => i.group === "Sider").slice(0, 6);
    const hits = q.length >= 2 ? data : [];
    return [...pages.map((p) => ({ group: p.group, label: p.label, hint: p.hint, href: p.href })), ...hits];
  }, [items, query, data]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % Math.max(results.length, 1);
      setActive(next);
      list.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active].href);
    }
  };

  // The groups in the order they first come
  const groups = [...new Set(results.map((r) => r.group))];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Søk"
        className={cn(
          "admin-glass inline-flex items-center gap-2 rounded-full text-sm text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
          compact ? "h-9 w-9 justify-center" : "h-9 w-[16rem] px-3.5 xl:w-[24rem]"
        )}
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        {!compact && (
          <>
            <span className="flex-1 text-left">Søk i admin</span>
            <kbd className="rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[11px] text-white/75">⌘K</kbd>
          </>
        )}
      </button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setQuery("");
        }}
      >
        <DialogContent showCloseButton={false} className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Søk i admin</DialogTitle>
          <DialogDescription className="sr-only">Sider, innstillinger, funksjoner, guider, produkter, ordrer, gavekort og kunder.</DialogDescription>
          <div className="flex items-center gap-2.5 border-b px-4">
            <Search className="h-4 w-4 shrink-0 text-foreground/45" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
                if (e.target.value.trim().length < 2) setData([]);
              }}
              onKeyDown={onKeyDown}
              placeholder="Søk etter sider, innstillinger, produkter, ordrer …"
              aria-label="Søk"
              role="combobox"
              aria-expanded
              aria-controls="sok-treff"
              aria-activedescendant={results[active] ? `sok-${active}` : undefined}
              className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-foreground/40"
            />
            {busy && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-foreground/40" aria-label="Søker" />}
          </div>

          <ul id="sok-treff" ref={list} role="listbox" aria-label="Treff" className="max-h-[60vh] overflow-y-auto p-2">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Fant ingenting på «{query.trim()}».</li>}
            {groups.map((g) => (
              <li key={g} role="presentation">
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{query.trim() ? g : "Gå til"}</p>
                <ul role="presentation">
                  {results.map((r, i) =>
                    r.group !== g ? null : (
                      <li key={`${r.href}-${i}`} id={`sok-${i}`} data-i={i} role="option" aria-selected={i === active}>
                        <button
                          type="button"
                          onMouseMove={() => setActive(i)}
                          onClick={() => go(r.href)}
                          className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm", i === active ? "bg-accent text-accent-foreground" : "hover:bg-secondary")}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{r.label}</span>
                            {r.hint && <span className="block truncate text-xs text-foreground/55">{r.hint}</span>}
                          </span>
                          {i === active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />}
                        </button>
                      </li>
                    )
                  )}
                </ul>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-3 border-t bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ for å velge</span>
            <span>Enter for å åpne</span>
            <span>Esc for å lukke</span>
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
