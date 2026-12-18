import type { CSSProperties } from "react";
import { surfaceLook, type SurfaceLook } from "./site-design";
import type { TenantSettings } from "./types";

// The layout «Rolig» of the standard template (SiteDesign.layout, src/components/sites/rolig/rolig.css):
// more air between the sections, narrower text and picture, and small, quiet buttons. From a customer's own pages
// (Ryan 2026-12-13), a choice for every business. It has the template's own header and footer; here are only
// the colours it takes from the owner's choices. Pure code.

type Look = Pick<TenantSettings, "brand" | "design">;

export const isRolig = (settings: Look) => settings.design?.layout === "rolig";

/** The footer's look, with the owner's own text colour on it (SiteDesign.tones) in «Rolig» */
export function footerLook(settings: Look): SurfaceLook | null {
  const look = surfaceLook(settings.design?.footer, settings.brand?.themeColor);
  const text = isRolig(settings) ? settings.design?.tones?.footerText : undefined;
  return look && text ? { ...look, style: { ...look.style, color: text } } : look;
}

/** On <body>: the bar over the header has the footer's colour, and the text on the buttons its own */
export function roligStyle(settings: Look): CSSProperties | undefined {
  if (!isRolig(settings)) return undefined;
  const footer = footerLook(settings);
  const buttonText = settings.design?.tones?.buttonText;
  return {
    ...(footer ? { "--footer": footer.style.background, "--footer-foreground": footer.style.color } : {}),
    ...(buttonText ? { "--primary-foreground": buttonText } : {}),
  } as CSSProperties;
}
