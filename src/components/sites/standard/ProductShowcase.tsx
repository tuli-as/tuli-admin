"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";

// Produktutstilling (Ryan 2026-11-26: a customer's «Sortene», for every business): one fixed scene that
// fills the screen, where the picture, its sticker and the text change in step with the scroll through
// the track. `.utstilling` in globals.css. Do not put overflow, transform or filter on the track or its
// parents (it breaks position: sticky). With reduced motion the products change without movement.

const HOLD = 0.3; // share of each step where the picture stands still before and after the change

export interface ShowcaseItem {
  slug: string;
  name: string;
  tagline: string;
  facts: { label: string; value: string }[];
  badge: string[];
  color: string;
  inkColor: string;
  image: string;
}

export default function ProductShowcase({ items, button }: { items: ShowcaseItem[]; button: { label: string; href: string } }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const copies = useRef<(HTMLDivElement | null)[]>([]);
  const pictures = useRef<(HTMLDivElement | null)[]>([]);
  const stickers = useRef<(HTMLDivElement | null)[]>([]);
  const dots = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const track = trackRef.current;
    const scene = sceneRef.current;
    const N = items.length;
    if (!track || !scene || N === 0) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let top = 0;
    let range = 1;
    let queued = false;
    let lastKey = "";
    let shown = -1;

    const measure = () => {
      const r = track.getBoundingClientRect();
      top = r.top + window.scrollY;
      range = Math.max(1, r.height - window.innerHeight);
    };
    const activate = (i: number) => {
      shown = i;
      dots.current.forEach((d, j) => d?.classList.toggle("is-on", j === i));
      copies.current.forEach((c, j) => c?.classList.toggle("is-on", j === i));
    };
    const paint = () => {
      queued = false;
      const p = Math.min(1, Math.max(0, (window.scrollY - top) / range));
      const pos = p * Math.max(0, N - 1);
      const i = Math.max(0, Math.min(N - 2, Math.floor(pos)));
      const u = pos - i;
      let t = N < 2 ? 0 : Math.min(1, Math.max(0, (u - HOLD) / (1 - 2 * HOLD)));
      t = calm.matches ? (t < 0.5 ? 0 : 1) : t * t * (3 - 2 * t);
      const key = i + ":" + t.toFixed(3);
      if (key === lastKey) return;
      lastKey = key;
      const shift = calm.matches ? 0 : 26;
      for (let j = 0; j < N; j++) {
        let y = 0;
        let sc = 1;
        let ot = 0;
        if (j === i) {
          y = -shift * t;
          sc = 1 - 0.04 * t;
          ot = Math.max(0, 1 - t * 1.8);
        } else if (j === i + 1) {
          y = shift * (1 - t);
          sc = 0.96 + 0.04 * t;
          ot = Math.max(0, (t - 0.45) / 0.55);
        }
        const jo = j === i ? Math.max(0, 1 - t * 1.6) : j === i + 1 ? Math.max(0, (t - 0.3) / 0.7) : 0;
        const copy = copies.current[j];
        const picture = pictures.current[j];
        const sticker = stickers.current[j];
        if (copy) {
          copy.style.opacity = String(ot);
          copy.style.transform = `translateY(${y.toFixed(1)}px)`;
        }
        if (picture) {
          picture.style.opacity = String(jo);
          picture.style.transform = `translateY(${(y * 0.6).toFixed(1)}px) scale(${sc.toFixed(3)})`;
        }
        if (sticker) {
          sticker.style.opacity = String(jo);
          sticker.style.transform = `translateY(${(y * 0.3).toFixed(1)}px) rotate(-9deg) scale(${(0.92 + 0.08 * jo).toFixed(3)})`;
        }
      }
      const idx = t < 0.5 ? i : i + 1;
      if (idx !== shown) activate(idx);
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(paint);
    };
    const remeasure = () => {
      measure();
      lastKey = "";
      queue();
    };
    const observer = new IntersectionObserver(
      ([e]) => {
        scene.classList.toggle("is-on", e.isIntersecting);
        if (e.isIntersecting) remeasure();
      },
      { rootMargin: "30% 0px" }
    );
    observer.observe(track);
    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(remeasure, 120);
    };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", remeasure);
    document.fonts?.ready.then(remeasure);
    activate(0);
    measure();
    paint();
    return () => {
      observer.disconnect();
      clearTimeout(resizeTimer);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", remeasure);
    };
  }, [items.length]);

  const href = (slug: string) => (button.href === "/produkter" ? `/produkter/${slug}` : button.href);
  return (
    <div className="utstilling-spor" ref={trackRef} style={{ "--steg": Math.max(0, items.length - 1) } as React.CSSProperties}>
      <div className="utstilling-scene" ref={sceneRef}>
        <div className="utstilling-rute container mx-auto px-4">
          <div className="utstilling-tekster">
            {items.map((s, i) => (
              <div
                key={s.slug}
                ref={(el) => {
                  copies.current[i] = el;
                }}
                className="utstilling-tekst"
                style={{ opacity: i === 0 ? 1 : 0 }}
              >
                <h3 className="font-serif">{s.name}</h3>
                {s.tagline && <p className="sr-only">{s.tagline}</p>}
                {s.facts.length > 0 && (
                  <dl className="utstilling-fakta">
                    {s.facts.map((f) => (
                      <div key={f.label} className="contents">
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div>
                  <Link href={href(s.slug)} data-slot="button" className="utstilling-knapp" style={{ background: s.inkColor, color: s.color }}>
                    {button.label}
                  </Link>
                </div>
              </div>
            ))}
          </div>
          <div className="utstilling-bilde" aria-hidden="true">
            <div className="utstilling-glass kort">
              {items.map((s, i) => (
                <div
                  key={s.slug}
                  ref={(el) => {
                    pictures.current[i] = el;
                  }}
                  className="absolute inset-0"
                  style={{ opacity: i === 0 ? 1 : 0, background: s.color }}
                >
                  {s.image && <Image src={s.image} alt="" fill sizes="(max-width: 980px) 40vh, 640px" priority={i < 2} className="object-cover" />}
                </div>
              ))}
            </div>
            {items.map((s, i) =>
              s.badge.length ? (
                <div
                  key={s.slug}
                  ref={(el) => {
                    stickers.current[i] = el;
                  }}
                  className="klistremerke utstilling-merke"
                  style={{ "--k-bg": s.inkColor, "--k-ink": s.color, opacity: i === 0 ? 1 : 0 } as React.CSSProperties}
                >
                  {s.badge.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </div>
              ) : null
            )}
          </div>
        </div>
        <div className="utstilling-prikker" aria-hidden="true">
          {items.map((s, i) => (
            <i
              key={s.slug}
              ref={(el) => {
                dots.current[i] = el;
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
