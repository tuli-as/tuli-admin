"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { brandStyle } from "@/lib/tenant/brand-style";
import { colourCss } from "@/lib/tenant/looks";
import { safeHref, serializeRich, type RichNode } from "@/lib/tenant/rich-text";

/** Messages between the website builder in the admin and the website in its frame (same origin) */
export const PREVIEW_MESSAGES = {
  draft: "tuli:utkast",
  edit: "tuli:rediger",
  ready: "tuli:klar",
  refresh: "tuli:oppdater",
  focus: "tuli:marker",
  mode: "tuli:modus",
  text: "tuli:tekst",
  section: "tuli:seksjon",
  select: "tuli:velg",
  /** A text's font, size or alignment, from the text toolbar */
  look: "tuli:stil",
  /** The text toolbar's «Lenke»: the builder asks where to; the answer comes back as setLink */
  link: "tuli:lenke",
  setLink: "tuli:sett-lenke",
  /** An element in a section (a picture, a video, a button) was clicked */
  element: "tuli:element",
  /** The «+» on an element (or a section's own text): add something right after it */
  addElement: "tuli:nytt-element",
  /** The toolbar on an element (Ryan 2026-11-24): move it up or down, its settings, or delete it */
  elementAction: "tuli:element-handling",
} as const;

export type SectionAction = "opp" | "ned" | "skjul" | "slett" | "innstillinger" | "innhold" | "legg-til-for" | "legg-til-etter";

const CLOSED = /^\/(admin|api|konto|handlekurv|kasse|bekreftelse)(\/|$)/;

const STYLE = `
[data-tekst]{outline:1.5px dashed transparent;outline-offset:3px;border-radius:4px;cursor:text;transition:outline-color .12s}
[data-tekst]:hover{outline-color:color-mix(in oklab,currentColor 45%,transparent)}
[data-tekst]:focus{outline:2px solid #2f8f5b;outline-offset:3px}
[data-tekst]:empty::before,[data-tekst][data-tuli-tom]::before{content:attr(data-placeholder);opacity:.45;pointer-events:none}
[data-tekst][data-tuli-tom]{position:relative}
[data-tekst][data-tuli-tom]::before{position:absolute;inset:0 auto auto 0}
[data-edit^="block:"],[data-edit="heroImage"],[data-edit="header"],[data-edit="footer"]{outline:2px solid transparent;outline-offset:-2px;transition:outline-color .12s}
[data-edit^="block:"]:hover,[data-edit="heroImage"]:hover,[data-edit="header"]:hover,[data-edit="footer"]:hover{outline-color:color-mix(in oklab,#2f8f5b 55%,transparent)}
[data-edit][data-tuli-valgt]{outline:2px solid #2f8f5b!important}
[data-skjult]::after{content:attr(data-skjult);position:absolute;left:12px;top:12px;z-index:5;padding:2px 10px;border-radius:999px;background:#1e1b17;color:#fff;font:600 11px/1.6 system-ui,sans-serif;opacity:1}
#tuli-verktoy,#tuli-pluss-for,#tuli-pluss-etter,#tuli-pluss-element,#tuli-element-verktoy{position:fixed;z-index:2147483646;display:none;font:500 12px/1 system-ui,sans-serif}
#tuli-verktoy{gap:2px;padding:3px;border-radius:999px;background:#1e1b17;box-shadow:0 6px 18px rgba(0,0,0,.25)}
#tuli-verktoy button{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:999px;background:transparent;color:#fff;cursor:pointer}
#tuli-verktoy button:hover{background:rgba(255,255,255,.16)}
#tuli-verktoy button[data-a="slett"]:hover{background:#b42318}
#tuli-element-verktoy{gap:1px;padding:2px;border-radius:999px;background:#2563eb;box-shadow:0 4px 14px rgba(0,0,0,.25);transform:translateY(-50%)}
#tuli-element-verktoy button{display:grid;place-items:center;width:24px;height:24px;border:0;border-radius:999px;background:transparent;color:#fff;cursor:pointer}
#tuli-element-verktoy button:hover{background:rgba(255,255,255,.2)}
#tuli-element-verktoy button[data-a="slett"]:hover{background:#b42318}
#tuli-element-verktoy button:disabled{opacity:.35;cursor:default;background:transparent}
[data-tekst-skjult]{opacity:.4;text-decoration:line-through;text-decoration-thickness:1px}
#tuli-pluss-for,#tuli-pluss-etter{place-items:center;width:30px;height:30px;border:2px solid #fff;border-radius:999px;background:#2f8f5b;color:#fff;font-size:20px;line-height:1;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.25);transform:translate(-50%,-50%)}
#tuli-pluss-for:hover,#tuli-pluss-etter:hover{background:#246f47}
#tuli-pluss-element{place-items:center;width:24px;height:24px;border:2px solid #fff;border-radius:999px;background:#2563eb;color:#fff;font-size:17px;line-height:1;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.25);transform:translate(-50%,-50%)}
#tuli-pluss-element:hover{background:#1d4ed8}
[data-element]{outline:1.5px dashed transparent;outline-offset:6px;border-radius:10px;transition:outline-color .12s}
[data-element]:hover{outline-color:color-mix(in oklab,#2563eb 60%,transparent);cursor:pointer}
[data-element] iframe,[data-element] video{pointer-events:none}
#tuli-tekst{position:fixed;z-index:2147483647;display:none;align-items:center;gap:2px;padding:4px;border-radius:12px;background:#1e1b17;color:#fff;box-shadow:0 8px 22px rgba(0,0,0,.28);font:500 12px/1 system-ui,sans-serif}
#tuli-tekst select{height:28px;border:0;border-radius:8px;padding:0 6px;background:rgba(255,255,255,.1);color:#fff;font:inherit;cursor:pointer}
#tuli-tekst select option{color:#1e1b17}
#tuli-tekst button{display:grid;place-items:center;min-width:28px;height:28px;padding:0 6px;border:0;border-radius:8px;background:transparent;color:#fff;font:inherit;cursor:pointer}
#tuli-tekst button:hover{background:rgba(255,255,255,.16)}
#tuli-tekst button[aria-pressed="true"]{background:#2563eb}
#tuli-tekst .skille{width:1px;height:18px;margin:0 3px;background:rgba(255,255,255,.2)}
#tuli-tekst .farge{position:relative;display:grid;place-items:center;width:28px;height:28px;border-radius:8px;cursor:pointer}
#tuli-tekst .farge:hover{background:rgba(255,255,255,.16)}
#tuli-tekst .farge span{width:16px;height:16px;border-radius:999px;border:2px solid #fff;background:conic-gradient(#ef4444,#f59e0b,#22c55e,#3b82f6,#a855f7,#ef4444)}
#tuli-tekst .farge input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
`;

// Small line icons for the section toolbar (no library in here: it runs inside the website)
const ICON: Record<string, string> = {
  opp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  ned: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  innstillinger: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  skjul: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  innhold: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/>',
  venstre: '<path d="M4 6h16M4 12h10M4 18h13"/>',
  midten: '<path d="M4 6h16M7 12h10M5 18h14"/>',
  hoyre: '<path d="M4 6h16M10 12h10M7 18h13"/>',
  lenke: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  slett: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
};
const svg = (name: string) =>
  `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

/**
 * The website inside the website builder (Ryan 2026-11-22). Two modes, chosen in the builder:
 *
 * - «Rediger»: texts are written right on the page (data-tekst, sent to the builder as they are typed);
 *   a section shows a toolbar when the pointer is over it (move, settings, hide, delete) and a «+» above
 *   and below to add one there, and an element (or a section's heading) a small «+» under it that adds
 *   a text, a picture, a card, a video or a button right after it; a click on the hero, the header or the footer opens their settings.
 *   Links are not followed.
 * - «Test»: the website as visitors use it, with links and buttons working.
 *
 * In both, links to the admin, the login, the cart and the checkout, and away from the site, are not
 * followed, and forms are not sent: the builder shows the website, never the admin inside itself.
 * Only in a frame, from the admin on the same address, on pages in preview mode.
 */
export default function PreviewBridge() {
  const router = useRouter();
  useEffect(() => {
    if (window.self === window.top) return;
    const origin = window.location.origin;
    const post = (data: Record<string, unknown>) => window.parent.postMessage(data, origin);
    let editing = true;
    let selected: string | null = null;

    // ---- The note at the bottom, for what the preview does not do
    let noteTimer: number | undefined;
    const note = (text: string) => {
      let box = document.getElementById("forhandsvisning-melding");
      if (!box) {
        box = document.createElement("div");
        box.id = "forhandsvisning-melding";
        box.setAttribute("role", "status");
        box.style.cssText =
          "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;max-width:min(90vw,420px);padding:10px 16px;border-radius:999px;background:#1e1b17;color:#fff;font:500 13px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);text-align:center";
        document.body.appendChild(box);
      }
      box.textContent = text;
      box.style.display = "block";
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => box && (box.style.display = "none"), 2600);
    };

    // ---- Editing styles, the section toolbar and the «+» buttons
    const style = document.createElement("style");
    style.textContent = STYLE;
    const bar = document.createElement("div");
    bar.id = "tuli-verktoy";
    bar.innerHTML = (["innhold", "opp", "ned", "innstillinger", "skjul", "slett"] as const)
      .map(
        (a) =>
          `<button type="button" data-a="${a}" title="${{ innhold: "Legg til tekst, bilde, kort, video eller knapp", opp: "Flytt opp", ned: "Flytt ned", innstillinger: "Innstillinger", skjul: "Skjul eller vis", slett: "Slett" }[a]}">${svg(a)}</button>`
      )
      .join("");
    const plusBefore = document.createElement("button");
    plusBefore.id = "tuli-pluss-for";
    plusBefore.type = "button";
    plusBefore.title = "Legg til seksjon her";
    plusBefore.textContent = "+";
    const plusAfter = plusBefore.cloneNode(true) as HTMLButtonElement;
    plusAfter.id = "tuli-pluss-etter";
    // On the element under the pointer (Ryan 2026-11-24): something new right after it, in the same section
    const plusElement = document.createElement("button");
    plusElement.id = "tuli-pluss-element";
    plusElement.type = "button";
    plusElement.title = "Legg til tekst, bilde, kort, video eller knapp her";
    plusElement.setAttribute("aria-label", plusElement.title);
    plusElement.textContent = "+";
    // On the element under the pointer (Ryan 2026-11-24): move it, its settings, or delete it
    const elementBar = document.createElement("div");
    elementBar.id = "tuli-element-verktoy";
    const ELEMENT_ACTIONS = { opp: "Flytt opp", ned: "Flytt ned", innstillinger: "Innstillinger", skjul: "Skjul for besøkende", slett: "Slett" } as const;
    elementBar.innerHTML = (Object.keys(ELEMENT_ACTIONS) as (keyof typeof ELEMENT_ACTIONS)[])
      .map((a) => `<button type="button" data-a="${a}" title="${ELEMENT_ACTIONS[a]}" aria-label="${ELEMENT_ACTIONS[a]}">${svg(a)}</button>`)
      .join("");
    const ours = (t: Element) => bar.contains(t) || tools.contains(t) || elementBar.contains(t) || t === plusBefore || t === plusAfter || t === plusElement;

    let hovered: HTMLElement | null = null;
    const sectionOf = (el: Element | null): HTMLElement | null => {
      let found: HTMLElement | null = null;
      for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
        const e = n.dataset?.edit;
        if (e?.startsWith("block:") || e === "heroImage" || e === "header" || e === "footer") found = n;
      }
      return found;
    };
    const place = () => {
      if (!editing || !hovered || !document.contains(hovered)) {
        bar.style.display = plusBefore.style.display = plusAfter.style.display = "none";
        return;
      }
      const r = hovered.getBoundingClientRect();
      const hero = hovered.dataset.edit === "heroImage";
      // The header and the footer (Ryan 2026-11-24): edited like a section, with only their settings
      const frame = hovered.dataset.edit === "header" || hovered.dataset.edit === "footer";
      bar.style.display = "flex";
      bar.style.top = `${hovered.dataset.edit === "header" ? r.bottom + 8 : Math.max(r.top, 64) + 10}px`;
      // The hero: its settings, «Legg til» and a «+» under it; «Legg til» only where things can be added
      const content = hovered.dataset.innhold !== undefined;
      let shown = 0;
      bar.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
        const show = frame ? b.dataset.a === "innstillinger" : hero ? b.dataset.a === "innstillinger" || b.dataset.a === "innhold" : b.dataset.a !== "innhold" || content;
        b.style.display = show ? "grid" : "none";
        if (show) shown++;
      });
      bar.style.left = `${Math.min(r.right, window.innerWidth) - 16 - shown * 30}px`;
      const mid = `${r.left + r.width / 2}px`;
      plusBefore.style.display = hero || frame ? "none" : "grid";
      plusBefore.style.left = mid;
      plusBefore.style.top = `${r.top}px`;
      plusAfter.style.display = frame ? "none" : "grid";
      plusAfter.style.left = mid;
      plusAfter.style.top = `${r.bottom}px`;
    };
    const idOf = (el: HTMLElement) => {
      const e = el.dataset.edit ?? "";
      return e === "heroImage" ? "hero" : e === "header" || e === "footer" ? e : e.slice(6);
    };

    // The element under the pointer, or the section's own heading or text (then the new one comes first)
    // `own`: what the element's toolbar acts on (an element's id, or «toppknapp:<n>», the hero's buttons)
    let item: { el: HTMLElement; after: string | null; own?: string } | null = null;
    const itemOf = (t: Element, section: HTMLElement | null): typeof item => {
      if (!section || (section.dataset.innhold === undefined && section.dataset.edit !== "heroImage")) return null;
      const element = t.closest<HTMLElement>("[data-element]");
      if (element && section.contains(element)) {
        const id = (element.dataset.element ?? "").split(":")[1] ?? null;
        return { el: element, after: id, own: id ?? undefined };
      }
      // The hero's own buttons: what is added comes first under them
      const buttons = t.closest<HTMLElement>('[data-edit="heroButtons"]');
      // (the «+» under the button the pointer is on)
      const button = t.closest<HTMLElement>('[data-slot="button"]');
      if (buttons && section.contains(buttons)) return { el: button ?? buttons, after: null, own: button?.dataset.toppknapp !== undefined ? `toppknapp:${button.dataset.toppknapp}` : undefined };
      const text = t.closest<HTMLElement>("[data-tekst]");
      const own = text && /^((hero|about):(title|text)|block:[\w-]+:(title|text))$/.test(text.dataset.tekst ?? "");
      // A section's own heading or text: it can be hidden (not moved or deleted: the section has it)
      return own && section.contains(text) ? { el: text, after: null, own: `egen:${text.dataset.tekst}` } : null;
    };
    const placeItem = () => {
      if (!editing || !item || !document.contains(item.el)) {
        plusElement.style.display = elementBar.style.display = "none";
        return;
      }
      const r = item.el.getBoundingClientRect();
      plusElement.style.display = "grid";
      plusElement.style.left = `${r.left + r.width / 2}px`;
      plusElement.style.top = `${r.bottom + (item.el.dataset.element !== undefined ? 6 : 3)}px`;
      if (!item.own) {
        elementBar.style.display = "none";
        return;
      }
      // At its top right corner; first and last cannot move further. A section's own text: only «Skjul»
      elementBar.style.display = "flex";
      const ownText = item.own.startsWith("egen:");
      elementBar.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.style.display = (b.dataset.a === "skjul") === ownText ? "grid" : "none"));
      const skjul = elementBar.querySelector<HTMLButtonElement>('[data-a="skjul"]')!;
      const hidden = item.el.hasAttribute("data-tekst-skjult");
      skjul.title = skjul.ariaLabel = hidden ? "Vis for besøkende" : "Skjul for besøkende";
      const siblings = item.own.startsWith("toppknapp:")
        ? [...(item.el.parentElement?.querySelectorAll<HTMLElement>("[data-toppknapp]") ?? [])]
        : [...(item.el.closest("[data-elementer]")?.querySelectorAll<HTMLElement>("[data-element]") ?? [])];
      const at = siblings.indexOf(item.el);
      elementBar.querySelector<HTMLButtonElement>('[data-a="opp"]')!.disabled = at <= 0;
      elementBar.querySelector<HTMLButtonElement>('[data-a="ned"]')!.disabled = at === -1 || at >= siblings.length - 1;
      const off = item.el.dataset.element !== undefined ? 6 : 2;
      elementBar.style.top = `${Math.max(r.top - off, 8)}px`;
      elementBar.style.left = `${Math.max(8, Math.min(r.right + off - elementBar.offsetWidth, window.innerWidth - elementBar.offsetWidth - 8))}px`;
    };
    const onMove = (e: MouseEvent) => {
      if (!editing) return;
      const t = e.target as Element;
      if (ours(t)) return;
      const s = sectionOf(t);
      if (s !== hovered) {
        hovered = s;
        place();
      }
      const next = itemOf(t, s);
      if (next?.el !== item?.el) {
        item = next;
        placeItem();
      }
    };
    const act = (action: SectionAction) => {
      if (!hovered) return;
      post({ type: PREVIEW_MESSAGES.section, id: idOf(hovered), action });
    };
    bar.addEventListener("click", (e) => {
      const a = (e.target as Element).closest<HTMLButtonElement>("button")?.dataset.a as SectionAction | undefined;
      if (a) act(a);
    });
    plusBefore.addEventListener("click", () => act("legg-til-for"));
    plusAfter.addEventListener("click", () => act("legg-til-etter"));
    elementBar.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button");
      if (!b || b.disabled || !item?.own || !hovered) return;
      post({ type: PREVIEW_MESSAGES.elementAction, id: idOf(hovered), el: item.own, action: b.dataset.a });
    });
    plusElement.addEventListener("click", () => {
      if (!item || !hovered) return;
      post({ type: PREVIEW_MESSAGES.addElement, id: idOf(hovered), after: item.after });
    });

    // ---- Texts written on the page
    const plain = (() => {
      const probe = document.createElement("div");
      probe.contentEditable = "plaintext-only";
      return probe.contentEditable === "plaintext-only";
    })();
    // A text is made editable when the pointer (or a press) reaches it, not before: the page may still be
    // coming to life then, and React must find it as the server drew it. Texts may have bold, italics and
    // links (rich-text.ts); words-only ones (data-ren) are plain.
    const editable = (el: HTMLElement) => {
      if (!editing || el.hasAttribute("contenteditable")) return;
      el.setAttribute("contenteditable", el.dataset.ren !== undefined && plain ? "plaintext-only" : "true");
      el.setAttribute("spellcheck", "true");
    };
    const makeEditable = () => {
      if (!editing) document.querySelectorAll<HTMLElement>("[data-tekst][contenteditable]").forEach((el) => el.removeAttribute("contenteditable"));
    };
    const onReach = (e: Event) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tekst]");
      if (el) editable(el);
    };
    const textTimers = new Map<string, number>();
    // What was written, back to the markup: bold, italics and links kept, anything else as its words
    const nodesOf = (node: Node): RichNode[] => {
      if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? ""];
      if (!(node instanceof HTMLElement)) return [];
      const inner = () => [...node.childNodes].flatMap(nodesOf);
      const tag = node.tagName;
      if (tag === "BR") return ["\n"];
      if (tag === "B" || tag === "STRONG" || Number(node.style.fontWeight) >= 600) return [{ b: inner() }];
      if (tag === "I" || tag === "EM" || node.style.fontStyle === "italic") return [{ i: inner() }];
      if (tag === "A") {
        const href = safeHref(node.getAttribute("href"));
        return href ? [{ a: href, c: inner() }] : inner();
      }
      return inner();
    };
    const BLOCK = new Set(["P", "DIV", "LI", "H1", "H2", "H3", "BLOCKQUOTE"]);
    const valueOf = (el: HTMLElement) => {
      if (el.dataset.ren !== undefined) return el.innerText.replace(/\s+/g, " ").trim();
      if (el.dataset.multiline === undefined) return serializeRich([...el.childNodes].flatMap(nodesOf)).replace(/\s+/g, " ").trim();
      // Paragraphs: each block of its own, and the loose words between them
      const paras: string[] = [];
      let run: Node[] = [];
      const flush = () => {
        if (run.length) paras.push(serializeRich(run.flatMap(nodesOf)));
        run = [];
      };
      for (const child of el.childNodes) {
        if (child instanceof HTMLElement && BLOCK.has(child.tagName)) {
          flush();
          paras.push(serializeRich([...child.childNodes].flatMap(nodesOf)));
        } else run.push(child);
      }
      flush();
      return paras
        .map((p) => p.replace(/\n+$/, "").trim())
        .filter(Boolean)
        .join("\n\n");
    };
    const sendText = (el: HTMLElement) => {
      const path = el.dataset.tekst!;
      window.clearTimeout(textTimers.get(path));
      textTimers.delete(path);
      post({ type: PREVIEW_MESSAGES.text, path, value: valueOf(el) });
    };
    const onInput = (e: Event) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tekst]");
      if (!el || !editing) return;
      const path = el.dataset.tekst!;
      // Empty again (the browser may leave a line break): the placeholder shows
      el.toggleAttribute("data-tuli-tom", !el.textContent?.trim());
      window.clearTimeout(textTimers.get(path));
      textTimers.set(
        path,
        window.setTimeout(() => {
          textTimers.delete(path);
          post({ type: PREVIEW_MESSAGES.text, path, value: valueOf(el) });
        }, 350)
      );
      showTools();
    };
    // Pasted text comes as words only, so nothing from elsewhere ends up on the page
    const onPaste = (e: ClipboardEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tekst]");
      if (!el || !editing) return;
      e.preventDefault();
      const text = e.clipboardData?.getData("text/plain") ?? "";
      document.execCommand("insertText", false, el.dataset.multiline !== undefined ? text : text.replace(/\s+/g, " "));
    };
    const onDrop = (e: DragEvent) => {
      if (editing && (e.target as HTMLElement | null)?.closest?.("[data-tekst]")) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      const el = (e.target as HTMLElement).closest?.<HTMLElement>("[data-tekst]");
      if (!el || !editing) return;
      // One line: Enter is done
      if (e.key === "Enter" && el.dataset.multiline === undefined) {
        e.preventDefault();
        el.blur();
      }
      if (e.key === "Escape") el.blur();
    };

    // ---- The text toolbar: font, size, alignment, bold, italics and links, over the text being written
    const tools = document.createElement("div");
    tools.id = "tuli-tekst";
    tools.setAttribute("role", "toolbar");
    tools.setAttribute("aria-label", "Tekst");
    tools.innerHTML = `
      <select data-t="tag" data-element-tekst title="Type tekst" aria-label="Type tekst"><option value="p">Avsnitt</option><option value="h1">Overskrift 1</option><option value="h2">Overskrift 2</option><option value="h3">Overskrift 3</option><option value="over">Liten over overskrift</option></select>
      <span class="skille" data-element-tekst></span>
      <select data-t="font" title="Skrift" aria-label="Skrift"><option value="">Skrift</option><option value="klassisk">Klassisk</option><option value="moderne">Moderne</option><option value="elegant">Elegant</option></select>
      <select data-t="size" title="Størrelse" aria-label="Størrelse"><option value="">Størrelse</option><option value="s">Liten</option><option value="m">Middels</option><option value="l">Stor</option><option value="xl">Ekstra stor</option></select>
      <select data-t="color" title="Farge" aria-label="Farge"><option value="">Farge</option><option value="farge">Merkefargen</option><option value="mork">Mørk</option><option value="lys">Lys</option><option value="hvit">Hvit</option><option value="egen" disabled>Egen farge</option></select>
      <label class="farge" title="Egen farge"><span></span><input type="color" data-t="egen" aria-label="Egen farge"></label>
      <span class="skille"></span>
      ${(["venstre", "midten", "hoyre"] as const).map((a) => `<button type="button" data-t="align" data-v="${a}" title="${{ venstre: "Venstre", midten: "Midtstilt", hoyre: "Høyre" }[a]}" aria-label="${{ venstre: "Venstrejuster", midten: "Midtstill", hoyre: "Høyrejuster" }[a]}">${svg(a)}</button>`).join("")}
      <span class="skille" data-rik></span>
      <button type="button" data-t="bold" data-rik title="Fet" aria-label="Fet"><b>B</b></button>
      <button type="button" data-t="italic" data-rik title="Kursiv" aria-label="Kursiv"><i style="font-family:Georgia,serif">I</i></button>
      <button type="button" data-t="link" data-rik title="Lenke til en side eller en adresse" aria-label="Lenke">${svg("lenke")}</button>`;
    let current: HTMLElement | null = null;
    let range: Range | null = null;
    // The text and the words «Lenke» is for, kept while the builder asks where it goes (focus leaves then)
    let linkFor: { el: HTMLElement; range: Range } | null = null;
    const ATTR = { font: "font", size: "str", align: "juster", color: "farge", tag: "tagg" } as const;
    const lookOf = (el: HTMLElement) => ({ font: el.dataset.font, size: el.dataset.str, align: el.dataset.juster, color: el.dataset.farge, tag: el.dataset.tagg });
    // A text the owner added (not a card's): only it can be made a heading
    const isElementText = (el: HTMLElement) => /:el\.[\w-]+$/.test(el.dataset.tekst ?? "");
    const showTools = () => {
      if (!editing || !current || !document.contains(current)) {
        tools.style.display = "none";
        return;
      }
      const look = lookOf(current);
      tools.querySelector<HTMLSelectElement>('[data-t="font"]')!.value = look.font ?? "";
      tools.querySelector<HTMLSelectElement>('[data-t="size"]')!.value = look.size ?? "";
      tools.querySelector<HTMLSelectElement>('[data-t="tag"]')!.value = look.tag ?? "p";
      const colour = tools.querySelector<HTMLSelectElement>('[data-t="color"]')!;
      colour.value = look.color?.startsWith("#") ? "egen" : (look.color ?? "");
      tools.querySelector<HTMLInputElement>('[data-t="egen"]')!.value = look.color?.startsWith("#") ? look.color : "#1c1917";
      tools.querySelector<HTMLElement>(".farge span")!.style.background = colourCss(look.color) ?? "";
      tools.querySelectorAll<HTMLElement>("[data-element-tekst]").forEach((b) => (b.style.display = isElementText(current!) ? "" : "none"));
      tools.querySelectorAll<HTMLButtonElement>('[data-t="align"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === look.align)));
      const rich = current.dataset.ren === undefined;
      tools.querySelectorAll<HTMLElement>("[data-rik]").forEach((b) => (b.style.display = rich ? "" : "none"));
      // A text inside a line (a button's) has nothing to align
      const inline = getComputedStyle(current).display === "inline";
      tools.querySelectorAll<HTMLElement>('[data-t="align"]').forEach((b) => (b.style.display = inline ? "none" : ""));
      tools.style.display = "flex";
      const r = current.getBoundingClientRect();
      const h = tools.offsetHeight;
      const top = r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10;
      tools.style.top = `${Math.min(top, window.innerHeight - h - 8)}px`;
      tools.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - tools.offsetWidth - 8))}px`;
    };
    const setLook = (field: keyof typeof ATTR, value: string | undefined) => {
      if (!current) return;
      if (value) current.dataset[ATTR[field]] = value;
      else delete current.dataset[ATTR[field]];
      // The colour shows at once; a heading is another element, so the page is drawn again with it
      if (field === "color") current.style.color = colourCss(value) ?? "";
      const redraw = field === "tag";
      post({ type: PREVIEW_MESSAGES.look, path: current.dataset.tekst, look: lookOf(current), redraw });
      if (redraw) {
        const el = current;
        if (textTimers.has(el.dataset.tekst!)) sendText(el);
        current = null;
        el.blur();
      }
      showTools();
    };
    const keepRange = () => {
      const sel = window.getSelection();
      range = sel && sel.rangeCount && current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    };
    const backTo = () => {
      if (!current) return;
      current.focus({ preventScroll: true });
      if (range) {
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    };
    // The buttons keep the text in focus (and the marked words marked)
    tools.addEventListener("mousedown", (e) => {
      if ((e.target as Element).closest("button")) e.preventDefault();
    });
    tools.addEventListener("change", (e) => {
      const t = e.target as HTMLSelectElement | HTMLInputElement;
      const field = t.dataset.t;
      if (field === "egen") setLook("color", t.value);
      else if (field === "tag") return setLook("tag", t.value === "p" ? undefined : t.value);
      else setLook(field as "font" | "size" | "color", t.value || undefined);
      backTo();
    });
    // The own colour shows while it is being picked
    tools.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.t === "egen" && current) current.style.color = t.value;
    });
    tools.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button");
      if (!b || !current) return;
      const t = b.dataset.t;
      if (t === "align") setLook("align", current.dataset.juster === b.dataset.v ? undefined : b.dataset.v);
      if (t === "bold" || t === "italic") document.execCommand(t);
      if (t === "link") {
        keepRange();
        const sel = window.getSelection();
        const inLink = (sel?.anchorNode instanceof Element ? sel.anchorNode : sel?.anchorNode?.parentElement)?.closest("a");
        if ((!range || range.collapsed) && !inLink) return note("Marker ordene som skal bli en lenke først.");
        // Inside a link without words marked: the whole link
        if (inLink && (!range || range.collapsed)) {
          range = document.createRange();
          range.selectNodeContents(inLink);
        }
        linkFor = { el: current, range: range! };
        post({ type: PREVIEW_MESSAGES.link, path: current.dataset.tekst, href: inLink?.getAttribute("href") ?? "" });
      }
    });
    const onFocusIn = (e: FocusEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tekst]");
      if (el && editing) {
        current = el;
        showTools();
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && tools.contains(next)) return;
      // Sent at once when done, so nothing waits on a timer
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-tekst]");
      if (el && editing && textTimers.has(el.dataset.tekst!)) sendText(el);
      window.setTimeout(() => {
        if (!tools.contains(document.activeElement) && !(document.activeElement as HTMLElement | null)?.closest?.("[data-tekst]")) {
          current = null;
          showTools();
        }
      }, 0);
    };

    // ---- Clicks
    const mark = (scroll: boolean) => {
      document.querySelectorAll("[data-tuli-valgt]").forEach((el) => el.removeAttribute("data-tuli-valgt"));
      if (!selected || !editing) return;
      const el = document.querySelector<HTMLElement>(
        selected === "hero" ? '[data-edit="heroImage"]' : selected === "header" || selected === "footer" ? `[data-edit="${selected}"]` : `[data-edit="block:${CSS.escape(selected)}"]`
      );
      if (!el) return;
      el.setAttribute("data-tuli-valgt", "");
      if (scroll) el.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || ours(target)) return;
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (link) {
        const url = new URL(link.href, window.location.href);
        const away = url.origin !== window.location.origin;
        if (away || CLOSED.test(url.pathname)) {
          e.preventDefault();
          e.stopPropagation();
          if (!editing) note(away ? "Lenker til andre nettsteder åpnes ikke i forhåndsvisningen." : "Innlogging, handlekurv og kasse virker for besøkende, ikke i forhåndsvisningen.");
        }
      }
      if (!editing) return;
      // Editing: nothing is followed; a text is written in, the rest is chosen or opened
      if (link || target.closest("button,summary")) e.preventDefault();
      if (target.closest("[data-tekst]")) return;
      e.stopPropagation();
      const element = target.closest<HTMLElement>("[data-element]");
      if (element) {
        const [id, el] = (element.dataset.element ?? "").split(":");
        return post({ type: PREVIEW_MESSAGES.element, id, el });
      }
      const edit = target.closest<HTMLElement>("[data-edit]");
      const found = sectionOf(target);
      // The header and the footer open their own settings (or the part clicked: the menu, the tagline …)
      const section = found && found.dataset.edit !== "header" && found.dataset.edit !== "footer" ? found : null;
      if (section && (!edit || edit === section || edit.dataset.editOnly === undefined || edit.dataset.edit?.startsWith("block:"))) {
        const id = idOf(section);
        if (id === "hero") post({ type: PREVIEW_MESSAGES.edit, field: "heroImage" });
        else post({ type: PREVIEW_MESSAGES.select, id });
        return;
      }
      if (edit) post({ type: PREVIEW_MESSAGES.edit, field: edit.dataset.edit });
    };
    const onSubmit = (e: SubmitEvent) => {
      e.preventDefault();
      e.stopPropagation();
      note("Skjemaer sendes ikke fra forhåndsvisningen.");
    };

    // ---- Modes
    const setMode = (edit: boolean) => {
      editing = edit;
      if (edit) document.head.appendChild(style);
      else style.remove();
      if (edit) document.body.append(bar, plusBefore, plusAfter, plusElement, elementBar, tools);
      else {
        tools.remove();
        current = null;
        bar.remove();
        plusBefore.remove();
        plusAfter.remove();
        plusElement.remove();
        elementBar.remove();
      }
      hovered = null;
      item = null;
      place();
      placeItem();
      makeEditable();
      mark(false);
    };

    // ---- From the builder
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== window.parent) return;
      const data = e.data as { type?: string; values?: Record<string, string>; id?: string | null; edit?: boolean } | null;
      if (data?.type === PREVIEW_MESSAGES.mode) return setMode(data.edit !== false);
      // The builder's answer to «Lenke»: the marked words become a link (or stop being one)
      if (data?.type === PREVIEW_MESSAGES.setLink) {
        const href = (data as { href?: string | null }).href;
        const target = linkFor;
        linkFor = null;
        if (!target || href === undefined || !document.contains(target.el)) return;
        current = target.el;
        range = target.range;
        backTo();
        if (href) document.execCommand("createLink", false, href);
        else document.execCommand("unlink");
        sendText(target.el);
        showTools();
        return;
      }
      if (data?.type === PREVIEW_MESSAGES.focus) {
        selected = data.id ?? null;
        mark(true);
        return;
      }
      if (data?.type === PREVIEW_MESSAGES.refresh) {
        // Not while a text is being written: it would lose the place
        if (!(document.activeElement as HTMLElement | null)?.closest?.("[data-tekst]")) router.refresh();
        return;
      }
      // The colour and the look as they are chosen, before the draft is saved
      if (data?.type === PREVIEW_MESSAGES.draft && data.values) {
        const v = data.values;
        for (const field of ["knapper", "kort", "skrift"] as const) if (v[field]) document.body.dataset[field] = v[field];
        if (v.themeColor) {
          const s = brandStyle(v.themeColor);
          if (s) for (const [key, value] of Object.entries(s)) document.body.style.setProperty(key, String(value));
        }
      }
    };

    // The page is drawn again after each saved change: editing, marks and the toolbar again
    let frame = 0;
    const redrawn = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        makeEditable();
        if (selected && !document.querySelector("[data-tuli-valgt]")) mark(false);
        place();
        placeItem();
      });
    });

    window.addEventListener("message", onMessage);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseover", onReach, true);
    document.addEventListener("pointerdown", onReach, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("paste", onPaste, true);
    document.addEventListener("drop", onDrop, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    window.addEventListener("scroll", showTools, { passive: true });
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("scroll", placeItem, { passive: true });
    window.addEventListener("resize", place);
    window.addEventListener("resize", placeItem);
    redrawn.observe(document.body, { childList: true, subtree: true });
    setMode(true);
    post({ type: PREVIEW_MESSAGES.ready });
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseover", onReach, true);
      document.removeEventListener("pointerdown", onReach, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("paste", onPaste, true);
      document.removeEventListener("drop", onDrop, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("scroll", showTools);
      window.removeEventListener("scroll", place);
      window.removeEventListener("scroll", placeItem);
      window.removeEventListener("resize", place);
      window.removeEventListener("resize", placeItem);
      redrawn.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(noteTimer);
      textTimers.forEach((t) => window.clearTimeout(t));
      style.remove();
      bar.remove();
      tools.remove();
      plusBefore.remove();
      plusAfter.remove();
      plusElement.remove();
      elementBar.remove();
    };
  }, [router]);
  return null;
}
