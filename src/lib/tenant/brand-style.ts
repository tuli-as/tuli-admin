import type { CSSProperties } from "react";

// The standard template in the business's colour: --primary (buttons, the hero) from
// settings.brand.themeColor, with white or dark text on it depending on how light it is. The old
// looks keep the colours in globals.css. Pure code.

export function readableOn(hex: string): "#ffffff" | "#1c1917" {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? "#1c1917" : "#ffffff";
}

/** The colour mixed towards black: 0.65 gives a deep shade for the footer */
export function darken(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  return `#${[0, 2, 4]
    .map((i) => Math.round(parseInt(m[1].slice(i, i + 2), 16) * (1 - amount)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function brandStyle(themeColor: string | undefined): CSSProperties | undefined {
  if (!themeColor || !/^#[0-9a-f]{6}$/i.test(themeColor)) return undefined;
  return {
    "--primary": themeColor,
    "--primary-foreground": readableOn(themeColor),
    "--ring": themeColor,
    // The colour itself, also inside sections that swap --primary (looks.ts: texts and buttons in «Farge»)
    "--merke": themeColor,
    "--merke-forgrunn": readableOn(themeColor),
    "--merke-mork": darken(themeColor, 0.65),
    "--footer": darken(themeColor, 0.65),
    "--footer-foreground": "#f5f5f4",
  } as CSSProperties;
}
