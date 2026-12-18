"use client";

import { useRef, useState } from "react";
import { haptic } from "@/components/app/bridge";

// The menu pill at the bottom on phones (MobileTabs in the admin, DriftTabs in drift): press and slide
// the finger along it and the lens follows; let go, and the page under the finger opens. Holding «Mer»
// opens it at once. With haptics (Ryan 2026-11-30): a light tap when the finger lands, a tick each time
// the lens comes to a new tab, and a firmer one when «Mer» opens by holding.

interface Press {
  id: number;
  startX: number;
  moved: boolean;
  held: ReturnType<typeof setTimeout> | undefined;
  heldOpen: boolean;
  tab: number;
}

/**
 * `count` is the tabs and «Mer», which is last. The bar's children with `data-fane` are the tabs, in
 * order; a release on one clicks it, so the page opens as a click on it would.
 */
export function usePillPress({ count, open, setOpen }: { count: number; open: boolean; setOpen: (next: boolean | ((open: boolean) => boolean)) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  // Where the lens is while a finger holds the pill: its left edge and width, in px
  const [lens, setLens] = useState<{ x: number; w: number } | null>(null);
  const press = useRef<Press | null>(null);
  const swallowClick = useRef(0);
  const more = count - 1;

  /** The tab under a finger at clientX, and where the lens stands for it (following the finger) */
  const at = (clientX: number) => {
    const rect = bar.current!.getBoundingClientRect();
    const inner = rect.width - 8;
    const w = inner / count;
    const rel = Math.min(Math.max(clientX - rect.left - 4, 0), inner - 0.01);
    return { i: Math.floor(rel / w), x: Math.min(Math.max(rel - w / 2, 0), inner - w), w };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || !bar.current) return;
    const { i, x, w } = at(event.clientX);
    const held =
      i === more && !open
        ? setTimeout(() => {
            if (press.current) press.current.heldOpen = true;
            haptic("middels");
            setOpen(true);
          }, 380)
        : undefined;
    press.current = { id: event.pointerId, startX: event.clientX, moved: false, held, heldOpen: false, tab: i };
    haptic("lett");
    setLens({ x, w });
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    if (!p.moved && Math.abs(event.clientX - p.startX) > 6) {
      p.moved = true;
      clearTimeout(p.held);
    }
    const { i, x, w } = at(event.clientX);
    if (i !== p.tab) {
      p.tab = i;
      haptic("valg");
    }
    setLens({ x, w });
  };

  const end = (event: React.PointerEvent, cancelled = false) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    clearTimeout(p.held);
    press.current = null;
    setLens(null);
    if (cancelled) return;
    const { i } = at(event.clientX);
    if (i === more) {
      if (!p.heldOpen) setOpen((o) => !o);
    } else {
      setOpen(false);
      bar.current?.querySelectorAll<HTMLElement>("[data-fane]")[i]?.click();
    }
    // The browser's own click that follows the finger is not counted twice
    swallowClick.current = performance.now();
  };

  /** On the bar: the finger, and the click after it swallowed */
  const barProps = {
    ref: bar,
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: React.PointerEvent) => end(e),
    onPointerCancel: (e: React.PointerEvent) => end(e, true),
    onClickCapture: (event: React.MouseEvent) => {
      // A click right after the finger let go was handled above; a click from the keyboard is not
      if (performance.now() - swallowClick.current < 500 && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };

  /** The lens: under the finger while it holds the pill, else under the chosen tab */
  const lensStyle = (index: number): React.CSSProperties =>
    lens ? { width: lens.w, transform: `translateX(${lens.x}px) scale(1.1)` } : { width: `calc((100% - 0.5rem) / ${count})`, transform: `translateX(${index * 100}%)` };

  return { barProps, lens, lensStyle };
}
