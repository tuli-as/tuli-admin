import type { CSSProperties } from "react";
import { readableOn } from "./brand-style";
import type { ButtonLook, Surface } from "./types";

/**
 * The colours a text or a button may have in the website builder (Ryan 2026-11-24): the same choices as
 * a section's background (hvit, lys, farge, mørk, or the owner's own), so they match. «farge» is the
 * business's colour (--merke from brand-style.ts, which sections that swap --primary leave alone).
 * Pure code, used by the site, the builder's preview (PreviewBridge) and the server's check.
 */

const THEME = "var(--merke, #473b28)";
const NAMED: Record<string, { color: string; on: string }> = {
  hvit: { color: "#ffffff", on: "#1c1917" },
  lys: { color: `color-mix(in oklab, ${THEME} 9%, #faf8f4)`, on: "#1c1917" },
  farge: { color: THEME, on: "var(--merke-forgrunn, #ffffff)" },
  mork: { color: "var(--merke-mork, #191510)", on: "#f5f5f4" },
};

export const cleanColour = (value: unknown): Surface | undefined =>
  typeof value === "string" && (value in NAMED || /^#[0-9a-f]{6}$/i.test(value)) ? (value.toLowerCase() as Surface) : undefined;

/** The colour as CSS, for a text */
export function colourCss(value: unknown): string | undefined {
  const c = cleanColour(value);
  if (!c) return undefined;
  return NAMED[c]?.color ?? c;
}

const SHAPES = ["rund", "myk", "firkantet"] as const;
const SIZES = ["s", "m", "l"] as const;
const ICONS = ["kalender", "pil", "instagram"] as const;

export function cleanButtonLook(value: unknown): ButtonLook | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as ButtonLook;
  const look: ButtonLook = {
    color: cleanColour(v.color),
    shape: SHAPES.includes(v.shape as never) ? v.shape : undefined,
    size: SIZES.includes(v.size as never) ? v.size : undefined,
    icon: ICONS.includes(v.icon as never) ? v.icon : undefined,
  };
  return look.color || look.shape || look.size || look.icon ? look : undefined;
}

/** The size of the shadcn button for a look; large as before when none is chosen */
export const buttonSize = (look: ButtonLook | undefined) => ({ s: "sm", m: "default", l: "lg" } as const)[look?.size ?? "l"];

/**
 * What a button's own look puts on it: the shape (data-form, globals.css) and the colour (filled: the
 * colour with readable text on it; with a border: the border and the text).
 */
export function buttonLookProps(look: ButtonLook | undefined, variant: "fylt" | "kant"): { "data-form"?: string; style?: CSSProperties } {
  const out: { "data-form"?: string; style?: CSSProperties } = {};
  if (look?.shape) out["data-form"] = look.shape;
  const c = cleanColour(look?.color);
  if (c) {
    const named = NAMED[c];
    const color = named?.color ?? c;
    const on = named?.on ?? readableOn(c);
    out.style = variant === "kant" ? { background: "transparent", color, borderColor: color } : { background: color, color: on, borderColor: color };
  }
  return out;
}
