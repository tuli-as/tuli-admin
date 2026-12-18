import type { CSSProperties } from "react";
import { readableOn } from "./brand-style";
import { surfaceLook } from "./site-design";
import type { SiteTones, TenantSettings } from "./types";

// The layout «Luftig» of the standard template (SiteDesign.layout, src/components/sites/luftig): its colours,
// from the business's own. Everything follows the colour, the page, the footer and the small texts' colour
// the owner chose (Stil); a shade of its own (SiteDesign.tones) wins over what is worked out here. Pure code.

/** Each shade the layout draws with, and what it is called in the CSS (--lu-…) */
const VARS: Record<keyof SiteTones, string> = {
  ink: "ink",
  inkSoft: "ink-soft",
  line: "line",
  field: "field",
  buttonText: "button-text",
  menu: "menu",
  menuText: "menu-text",
  menuLink: "menu-link",
  footerText: "footer-text",
  footerSoft: "footer-soft",
  footerMuted: "footer-muted",
  footerLine: "footer-line",
  footerHover: "footer-hover",
  credit: "credit",
  creditText: "credit-text",
};
export const TONES = Object.keys(VARS) as (keyof SiteTones)[];

/** The shades as they were sent: only the known ones, and only plain colours */
export function cleanTones(value: unknown): SiteTones | undefined {
  if (!value || typeof value !== "object") return undefined;
  const out: SiteTones = {};
  for (const key of TONES) {
    const colour = (value as Record<string, unknown>)[key];
    if (typeof colour === "string" && /^#[0-9a-f]{6}$/i.test(colour)) out[key] = colour.toLowerCase() as `#${string}`;
  }
  return Object.keys(out).length ? out : undefined;
}

const mix = (a: string, percent: number, b: string) => `color-mix(in oklab, ${a} ${percent}%, ${b})`;

/** The colours as CSS variables, and the ones the header paints the browser with (iPhone's status bar) */
export function luftigLook(settings: Pick<TenantSettings, "brand" | "design" | "content">) {
  const { design = {}, content } = settings;
  const theme = /^#[0-9a-f]{6}$/i.test(settings.brand?.themeColor ?? "") ? settings.brand!.themeColor! : "#473b28";
  const page = surfaceLook(design.page, theme)?.style.background ?? "var(--background)";
  const footer = surfaceLook(design.footer ?? "mork", theme)!;
  const fg = footer.style.color;
  // On phones the header stands on the colour behind the hero's texts, and the menu has the same colour
  const heroMobile = content?.hero?.image ? content.hero.mobileStack : undefined;
  const t = design.tones ?? {};
  const menu = t.menu ?? heroMobile ?? theme;
  const menuText = t.menuText ?? readableOn(menu);
  const ink = t.ink ?? "#1c1917";
  const accent = design.accent ?? theme;
  const tones: Record<keyof SiteTones, string | undefined> = {
    ink,
    inkSoft: mix(ink, 78, "transparent"),
    line: mix(ink, 14, "transparent"),
    field: mix(theme, 9, "#faf8f4"),
    // Missing = the template's own text on its buttons
    buttonText: undefined,
    menu,
    menuText,
    menuLink: menuText,
    footerText: fg,
    footerSoft: mix(fg, 80, "transparent"),
    footerMuted: mix(fg, 65, "transparent"),
    footerLine: mix(fg, 18, "transparent"),
    footerHover: fg,
    credit: mix("#000000", 25, footer.style.background),
    creditText: mix(fg, 60, "transparent"),
    ...t,
  };
  const style: Record<string, string> = {
    "--lu-page": page,
    "--lu-accent": accent,
    "--lu-accent-text": readableOn(accent),
    "--lu-footer": footer.style.background,
    ...(heroMobile ? { "--lu-hero-mobile": heroMobile } : {}),
  };
  for (const key of TONES) if (tones[key]) style[`--lu-${VARS[key]}`] = tones[key]!;
  return {
    style: style as CSSProperties,
    /** The text on the menu is light, so the logo is made white there */
    menuWhite: readableOn(menuText) === "#1c1917",
    footerDark: footer.dark,
    edges: { top: heroMobile ?? page, bottom: footer.style.background, page, menu },
  };
}
