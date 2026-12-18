import { describe, expect, it } from "vitest";
import { cleanTones, luftigLook } from "./luftig";
import { cleanElements, cleanLook, lookAttrs } from "./rich-text";

describe("luftigLook", () => {
  it("makes every shade from the business's own colours", () => {
    const { style, edges, menuWhite } = luftigLook({ brand: { logo: "", themeColor: "#2e3f5c" }, design: { layout: "luftig" } });
    expect(style).toMatchObject({ "--lu-menu": "#2e3f5c", "--lu-menu-text": "#ffffff", "--lu-menu-link": "#ffffff", "--lu-footer-text": "#f5f5f4" });
    expect(style).not.toHaveProperty("--lu-hero-mobile");
    expect(edges.menu).toBe("#2e3f5c");
    expect(menuWhite).toBe(true);
  });

  it("has dark text on a light menu, and the footer as chosen", () => {
    const look = luftigLook({ brand: { logo: "", themeColor: "#2e3f5c" }, design: { layout: "luftig", footer: "hvit", tones: { menu: "#f3e9d2" } } });
    expect(look.style).toMatchObject({ "--lu-menu-text": "#1c1917", "--lu-footer": "#ffffff", "--lu-footer-text": "#1c1917" });
    expect(look.menuWhite).toBe(false);
    expect(look.footerDark).toBe(false);
  });

  it("lets the business's own shades win, and takes the menu's colour from the hero on phones", () => {
    const hero = { image: "/h.webp", mobileStack: "#E8AE43" as const };
    expect(luftigLook({ design: { layout: "luftig" }, content: { hero } }).style).toMatchObject({ "--lu-hero-mobile": "#E8AE43", "--lu-menu": "#E8AE43" });
    expect(luftigLook({ design: { layout: "luftig", tones: { menuText: "#ffffff", footerLine: "#45311f" } }, content: { hero } }).style).toMatchObject({ "--lu-menu-text": "#ffffff", "--lu-footer-line": "#45311f" });
  });
});

describe("cleanTones", () => {
  it("keeps only known shades in plain colours", () => {
    expect(cleanTones({ ink: "#1F1410", menu: "url(x)", annet: "#ffffff" })).toEqual({ ink: "#1f1410" });
    expect(cleanTones({ ink: "red" })).toBeUndefined();
    expect(cleanTones("x")).toBeUndefined();
  });
});

describe("a line before a small text", () => {
  it("is kept on a small text, and only there", () => {
    expect(cleanLook({ tag: "over", line: true })).toMatchObject({ tag: "over", line: true });
    expect(cleanLook({ tag: "h2", line: true })?.line).toBeUndefined();
    expect(lookAttrs({ tag: "over", line: true })).toHaveProperty("data-strek");
    expect(lookAttrs({ tag: "over" })).not.toHaveProperty("data-strek");
  });
  it("goes through with the element", () => {
    const [e] = cleanElements([{ id: "a", kind: "tekst", text: "Fra gården", look: { tag: "over", line: true } }], (h) => h, () => undefined) ?? [];
    expect(e).toMatchObject({ look: { line: true } });
  });
});
