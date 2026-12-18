import { describe, expect, it } from "vitest";
import { footerLook, isRolig, roligStyle } from "./rolig";
import type { TenantSettings } from "./types";

const brand = { logo: "", themeColor: "#473b28" };

describe("the layout «Rolig»", () => {
  it("gives the bar over the header the footer's colour, with the owner's own text colours", () => {
    const settings: Pick<TenantSettings, "brand" | "design"> = { brand, design: { layout: "rolig", footer: "#473b28", tones: { footerText: "#f5f1ea", buttonText: "#f7f5ef" } } };
    expect(roligStyle(settings)).toEqual({ "--footer": "#473b28", "--footer-foreground": "#f5f1ea", "--primary-foreground": "#f7f5ef" });
    expect(footerLook(settings)).toMatchObject({ dark: true, style: { background: "#473b28", color: "#f5f1ea" } });
  });

  it("follows the footer alone when there are no colours of its own", () => {
    expect(roligStyle({ brand, design: { layout: "rolig", footer: "hvit" } })).toEqual({ "--footer": "#ffffff", "--footer-foreground": "#1c1917" });
    expect(roligStyle({ brand, design: { layout: "rolig" } })).toEqual({});
  });

  it("changes nothing for the other layouts", () => {
    for (const layout of [undefined, "luftig"] as const) {
      const settings = { brand, design: { layout, footer: "#473b28" as const, tones: { footerText: "#f5f1ea" as const } } };
      expect(isRolig(settings)).toBe(false);
      expect(roligStyle(settings)).toBeUndefined();
      expect(footerLook(settings)?.style.color).toBe("#ffffff");
    }
  });
});
