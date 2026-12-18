"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, RotateCw, Smartphone, Tablet } from "lucide-react";
import { cn } from "@/lib/utils";
import { PREVIEW_MESSAGES } from "@/components/sites/standard/PreviewBridge";
import type { TextLook } from "@/lib/tenant/types";

/** Sent by the forms on the page when something is saved, so the preview shows it */
export const SITE_SAVED = "tuli:nettside-lagret";
export const siteSaved = () => window.dispatchEvent(new Event(SITE_SAVED));

/** What is typed but not saved yet, from the form to the preview (shown at once, PreviewBridge) */
export const SITE_DRAFT = "tuli:nettside-utkast";
export const sendDraft = (values: Record<string, string>) => window.dispatchEvent(new CustomEvent(SITE_DRAFT, { detail: values }));

/** The draft is saved: the preview is drawn again from it, without loading the page anew */
export const SITE_REFRESH = "tuli:nettside-oppdater";
export const refreshPreview = () => window.dispatchEvent(new Event(SITE_REFRESH));

/** «Rediger» or «Test»: what the pointer does in the preview */
export const SITE_MODE = "tuli:nettside-modus";
export const setPreviewMode = (edit: boolean) => window.dispatchEvent(new CustomEvent(SITE_MODE, { detail: edit }));

/** What the owner did in the preview (a text written, a section's toolbar, a click), for the builder */
export const SITE_EVENT = "tuli:nettside-fra-siden";
export type PreviewEvent =
  | { type: "tekst"; path: string; value: string }
  | { type: "seksjon"; id: string; action: string }
  | { type: "velg"; id: string }
  | { type: "felt"; field: string }
  /** redraw: the page must be drawn again (a text made a heading) */
  | { type: "stil"; path: string; look: TextLook; redraw?: boolean }
  | { type: "lenke"; path: string; href: string }
  | { type: "element"; id: string; el: string }
  /** The «+» on an element: something new after it (null = first, under the section's own heading) */
  | { type: "nytt-element"; id: string; after: string | null }
  /** The toolbar on an element: el is its id, or «toppknapp:<n>» for the hero's own buttons */
  | { type: "element-handling"; id: string; el: string; action: "opp" | "ned" | "innstillinger" | "slett" | "skjul" };

/** The answer to «Lenke» in the text toolbar: the marked words link there (null = no link) */
export const SITE_LINK = "tuli:nettside-lenke";
export const answerLink = (href: string | null) => window.dispatchEvent(new CustomEvent(SITE_LINK, { detail: href }));

/** Mark a section in the preview (the one open in the panel), and bring it into view; null = none */
export const SITE_HIGHLIGHT = "tuli:nettside-marker";
export const highlightBlock = (id: string | null) => window.dispatchEvent(new CustomEvent(SITE_HIGHLIGHT, { detail: id }));

/** Show another page of the website in the preview (the page being edited) */
export const SITE_NAVIGATE = "tuli:nettside-ga-til";
export const showPage = (path: string) => window.dispatchEvent(new CustomEvent(SITE_NAVIGATE, { detail: path }));

const PREVIEW = "/api/forhandsvisning";
const DEVICES = {
  pc: { label: "PC", icon: Monitor, width: 1280, height: Infinity },
  nettbrett: { label: "Nettbrett", icon: Tablet, width: 820, height: 1180 },
  mobil: { label: "Mobil", icon: Smartphone, width: 390, height: 844 },
} as const;
type Device = keyof typeof DEVICES;

/**
 * The website in a frame, as a PC, a tablet or a phone shows it (Ryan 2026-11-22), also before the site
 * is published (src/lib/tenant/preview.ts). The frame is drawn at the device's own width and scaled down
 * to the room there is, so the layout is the one visitors get. What is typed shows at once, a click on a
 * text opens its field, and the page loads again (where it was) when something is saved.
 */
export default function SitePreview({ host, published, className }: { host: string; published: boolean; className?: string }) {
  const [chosen, setDevice] = useState<Device | null>(null);
  // The page shown: the one being edited (kept here, so it is right also before the frame is there)
  const [path, setPath] = useState("/");
  const src = `${PREVIEW}?sti=${encodeURIComponent(path)}`;
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  // The last draft, sent again when the page in the frame has loaded (after a reload or a click on a link)
  const draft = useRef<Record<string, string> | null>(null);
  // «Rediger» or «Test», and the section marked, sent again to each page that loads
  const mode = useRef(true);
  const marked = useRef<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setRoom({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const reload = () => {
    try {
      frame.current?.contentWindow?.location.reload();
    } catch {
      if (frame.current) frame.current.src = frame.current.src;
    }
  };

  useEffect(() => {
    const origin = window.location.origin;
    const post = () => frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.draft, values: draft.current }, origin);
    const onSaved = () => {
      draft.current = null;
      reload();
    };
    const onDraft = (e: Event) => {
      draft.current = (e as CustomEvent<Record<string, string>>).detail;
      post();
    };
    const tell = (detail: PreviewEvent) => window.dispatchEvent(new CustomEvent(SITE_EVENT, { detail }));
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const data = e.data as { type?: string; field?: string; path?: string; value?: string; id?: string; action?: string; look?: TextLook; href?: string; el?: string; after?: string | null; redraw?: boolean } | null;
      if (data?.type === PREVIEW_MESSAGES.ready) {
        // A page that has just loaded: in the mode the builder is in, with the draft and the mark
        frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.mode, edit: mode.current }, origin);
        if (marked.current) frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.focus, id: marked.current }, origin);
        if (draft.current) post();
      }
      if (data?.type === PREVIEW_MESSAGES.edit && data.field) {
        tell({ type: "felt", field: data.field });
      }
      if (data?.type === PREVIEW_MESSAGES.text && data.path) tell({ type: "tekst", path: data.path, value: data.value ?? "" });
      if (data?.type === PREVIEW_MESSAGES.section && data.id && data.action) tell({ type: "seksjon", id: data.id, action: data.action });
      if (data?.type === PREVIEW_MESSAGES.select && data.id) tell({ type: "velg", id: data.id });
      if (data?.type === PREVIEW_MESSAGES.look && data.path) tell({ type: "stil", path: data.path, look: data.look ?? {}, redraw: data.redraw === true });
      if (data?.type === PREVIEW_MESSAGES.link && data.path) tell({ type: "lenke", path: data.path, href: data.href ?? "" });
      if (data?.type === PREVIEW_MESSAGES.element && data.id && data.el) tell({ type: "element", id: data.id, el: data.el });
      if (data?.type === PREVIEW_MESSAGES.elementAction && data.id && data.el && ["opp", "ned", "innstillinger", "slett", "skjul"].includes(data.action ?? ""))
        tell({ type: "element-handling", id: data.id, el: data.el, action: data.action as "opp" | "ned" | "innstillinger" | "slett" | "skjul" });
      if (data?.type === PREVIEW_MESSAGES.addElement && data.id) tell({ type: "nytt-element", id: data.id, after: typeof data.after === "string" ? data.after : null });
    };
    const onMode = (e: Event) => {
      mode.current = (e as CustomEvent<boolean>).detail;
      frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.mode, edit: mode.current }, origin);
    };
    window.addEventListener(SITE_MODE, onMode);
    const onRefresh = () => frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.refresh }, origin);
    const onNavigate = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      setPath((was) => {
        // The same page again (a new page that was just saved): load it anew
        if (was === next && frame.current) frame.current.src = `${PREVIEW}?sti=${encodeURIComponent(next)}`;
        return next;
      });
    };
    window.addEventListener(SITE_NAVIGATE, onNavigate);
    const onHighlight = (e: Event) => {
      marked.current = (e as CustomEvent<string | null>).detail;
      frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.focus, id: marked.current }, origin);
    };
    window.addEventListener(SITE_HIGHLIGHT, onHighlight);
    const onLink = (e: Event) => frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGES.setLink, href: (e as CustomEvent<string | null>).detail }, origin);
    window.addEventListener(SITE_LINK, onLink);
    window.addEventListener(SITE_REFRESH, onRefresh);
    window.addEventListener(SITE_SAVED, onSaved);
    window.addEventListener(SITE_DRAFT, onDraft);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener(SITE_REFRESH, onRefresh);
      window.removeEventListener(SITE_NAVIGATE, onNavigate);
      window.removeEventListener(SITE_HIGHLIGHT, onHighlight);
      window.removeEventListener(SITE_LINK, onLink);
      window.removeEventListener(SITE_MODE, onMode);
      window.removeEventListener(SITE_SAVED, onSaved);
      window.removeEventListener(SITE_DRAFT, onDraft);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  // Publishing changes what the frame may show, so it loads again then too
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else reload();
  }, [published]);

  // The phone to begin with when the room is narrow: a PC that small is hard to read
  const device: Device = chosen ?? (room && room.width < 520 ? "mobil" : "pc");
  const { width, height: deviceHeight } = DEVICES[device];
  const framed = device !== "pc";
  // The room inside the padding around a tablet or a phone
  const w = room ? room.width - (framed ? 48 : 0) : 0;
  const h = room ? room.height - (framed ? 48 : 0) : 0;
  // The PC always fills the room; a tablet or a phone keeps its own size when there is room for it
  const scale = w > 0 ? (framed ? Math.min(1, w / width, h / Math.min(deviceHeight, 760)) : w / width) : 0;
  const height = scale ? Math.min(deviceHeight, h / scale) : 0;

  return (
    <section aria-label="Forhåndsvisning av nettsiden" className={cn("glass-kort rounded-[22px] @container flex flex-col overflow-hidden", className)}>
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
        <div role="group" aria-label="Vis som" className="flex shrink-0 rounded-full bg-secondary p-0.5">
          {(Object.keys(DEVICES) as Device[]).map((d) => {
            const Icon = DEVICES[d].icon;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                aria-pressed={device === d}
                aria-label={DEVICES[d].label}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  device === d ? "bg-card shadow-sm" : "text-foreground/60 hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden @md:inline" aria-hidden>
                  {DEVICES[d].label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="order-last flex w-full min-w-0 items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs text-foreground/70 @2xl:order-none @2xl:mx-auto @2xl:w-auto @2xl:max-w-md @2xl:flex-1">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", published ? "bg-ok" : "bg-warn")} aria-hidden />
          <span className="min-w-0 flex-1 truncate">{host}</span>
          <span className="shrink-0">{published ? "Publisert" : "Ikke publisert"}</span>
        </div>
        <div className="ml-auto flex shrink-0 items-center @2xl:ml-0">
          <button type="button" onClick={reload} title="Last inn på nytt" aria-label="Last forhåndsvisningen inn på nytt" className="grid h-8 w-8 place-items-center rounded-full text-foreground/60 hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
            <RotateCw className="h-4 w-4" aria-hidden />
          </button>
          {/* Says what it opens (Ryan 2026-11-24): what is being worked on, which visitors do not see yet */}
          <a
            href={src}
            target="_blank"
            rel="noopener"
            title="Åpner det dere holder på med i en egen fane, slik det blir på nettsiden. Besøkende ser det ikke før dere publiserer."
            className="inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium text-foreground/60 hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
            <span className="sr-only @4xl:not-sr-only">Se utkast i egen fane</span>
          </a>
        </div>
      </div>
      <div ref={box} className={cn("relative min-h-0 flex-1 overflow-hidden", framed ? "bg-secondary/60 p-6" : "bg-white")}>
        {scale > 0 && (
          <div
            className={cn(
              "origin-top-left overflow-hidden bg-white",
              device === "mobil" && "rounded-[30px] border-[7px] border-[#1e1b17] shadow-xl",
              device === "nettbrett" && "rounded-[24px] border-[10px] border-[#1e1b17] shadow-xl"
            )}
            style={{
              width,
              height,
              transform: `scale(${scale})`,
              // Centred when the device is narrower than the room
              marginLeft: framed ? Math.max(0, (w - width * scale) / 2) : 0,
            }}
          >
            <iframe ref={frame} src={src} title="Nettsiden" className="h-full w-full border-0" />
          </div>
        )}
      </div>
    </section>
  );
}
