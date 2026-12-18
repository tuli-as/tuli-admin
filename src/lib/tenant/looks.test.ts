import { describe, expect, it } from "vitest";
import { buttonLookProps, buttonSize, cleanButtonLook, cleanColour, colourCss } from "./looks";
import { cleanElements, cleanLook, lookAttrs, lookStyle } from "./rich-text";

describe("looks", () => {
  it("allows the named colours and #rrggbb, nothing else", () => {
    expect(["farge", "mork", "lys", "hvit", "#A1B2C3", "red", "#fff", "url(x)", 3].map(cleanColour)).toEqual(["farge", "mork", "lys", "hvit", "#a1b2c3", undefined, undefined, undefined, undefined]);
    expect(colourCss("farge")).toContain("--merke");
    expect(colourCss("#123456")).toBe("#123456");
  });

  it("keeps a text's colour and heading level, and only allowed ones", () => {
    expect(cleanLook({ color: "mork", tag: "h2" })).toEqual({ color: "mork", tag: "h2" });
    expect(cleanLook({ color: "javascript:x", tag: "h4" })).toBeUndefined();
    // A paragraph is the default, so it is not stored
    expect(cleanLook({ tag: "p" })).toBeUndefined();
    expect(lookAttrs({ color: "#112233", tag: "h3" })).toEqual({ "data-farge": "#112233", "data-tagg": "h3" });
    expect(lookStyle({ color: "#112233" })).toEqual({ color: "#112233" });
  });

  it("keeps a button's colour, shape and size", () => {
    expect(cleanButtonLook({ color: "farge", shape: "myk", size: "s", extra: 1 })).toEqual({ color: "farge", shape: "myk", size: "s" });
    expect(cleanButtonLook({ shape: "stjerne", size: "xxl" })).toBeUndefined();
    expect(buttonSize(undefined)).toBe("lg");
    expect(buttonSize({ size: "s" })).toBe("sm");
  });

  it("draws a button filled with readable text, or with a border", () => {
    expect(buttonLookProps({ color: "#ffffff", shape: "rund" }, "fylt")).toEqual({ "data-form": "rund", style: { background: "#ffffff", color: "#1c1917", borderColor: "#ffffff" } });
    expect(buttonLookProps({ color: "#000000" }, "kant").style).toEqual({ background: "transparent", color: "#000000", borderColor: "#000000" });
    expect(buttonLookProps(undefined, "fylt")).toEqual({});
  });

  it("keeps a button element's look", () => {
    const [b] = cleanElements([{ id: "k", kind: "knapp", label: "Bestill", href: "/kontakt", look: { color: "mork", size: "m", bad: "x" } }], (h) => h, () => undefined)!;
    expect(b).toMatchObject({ kind: "knapp", look: { color: "mork", size: "m" } });
  });
});
