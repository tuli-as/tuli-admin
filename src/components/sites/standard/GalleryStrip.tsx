"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The gallery as a row to swipe (SiteBlock.layout «karusell», Ryan 2026-11-26: a customer's «Fra
 * gården»), with a counter and arrows on big screens. The heading is drawn by the section (`head`).
 */
export default function GalleryStrip({ shots, head, label }: { shots: { src: string; alt: string }[]; head: React.ReactNode; label: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const step = () => {
    const first = strip.current?.firstElementChild;
    return first ? first.getBoundingClientRect().width + 16 : 0;
  };
  const update = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const s = step() || 1;
    setIndex(Math.min(shots.length - 1, Math.round(el.scrollLeft / s)));
    setAtStart(el.scrollLeft < 8);
    setAtEnd(el.scrollLeft > el.scrollWidth - el.clientWidth - 8);
  }, [shots.length]);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update]);
  const arrow = "grid h-12 w-12 place-items-center rounded-full border-[1.5px] transition-colors hover:border-foreground hover:bg-secondary disabled:cursor-default disabled:opacity-30";
  return (
    <>
      <div className="mb-6 flex flex-col items-start gap-4 md:mb-10 md:flex-row md:items-end md:justify-between">
        <div>{head}</div>
        {shots.length > 1 && (
          <div className="hidden items-center gap-2.5 md:flex">
            <span className="font-serif tabular-nums text-foreground/60">
              {pad(index + 1)} / {pad(shots.length)}
            </span>
            <button type="button" className={arrow} aria-label="Forrige bilde" disabled={atStart} onClick={() => strip.current?.scrollBy({ left: -step(), behavior: "smooth" })}>
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" className={arrow} aria-label="Neste bilde" disabled={atEnd} onClick={() => strip.current?.scrollBy({ left: step(), behavior: "smooth" })}>
              <ArrowRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div
        ref={strip}
        tabIndex={0}
        role="region"
        aria-label={`${label}, sveip for å bla`}
        onScroll={update}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-scrollbar]:hidden"
      >
        {shots.map((s) => (
          <figure key={s.src} className="kort relative aspect-[4/5] w-[78vw] max-w-[340px] shrink-0 snap-start overflow-hidden rounded-3xl bg-secondary md:w-[30%] md:max-w-none">
            <Image src={s.src} alt={s.alt} fill sizes="(min-width: 768px) 30vw, 78vw" className="object-cover" />
          </figure>
        ))}
      </div>
    </>
  );
}
