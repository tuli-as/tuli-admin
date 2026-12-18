import { describe, expect, it } from "vitest";
import { TULI_FOOTER_MARK, withTuliFooter } from "./levert-av";

describe("«Tjenesten er levert med Tuli.no»", () => {
  it("goes where the layout marks it", () => {
    const e = withTuliFooter({
      html: `<body><p>Hei</p>${TULI_FOOTER_MARK}<p>slutt</p></body>`,
      text: "Hei",
    });
    expect(e.html.indexOf("Tjenesten er levert med Tuli.no")).toBeLessThan(e.html.indexOf("slutt"));
    expect(e.html).not.toContain(TULI_FOOTER_MARK);
    expect(e.text).toBe("Hei\n\n—\nTjenesten er levert med Tuli.no (https://tuli.no)");
  });

  it("goes before </body>, or last, without a mark", () => {
    expect(withTuliFooter({ html: "<body><p>Kode</p></body>", text: "" }).html).toMatch(/Tuli\.no<\/a><\/td>\s*<\/tr><\/table><\/body>$/);
    expect(withTuliFooter({ html: "<p>Kode</p>", text: "" }).html).toMatch(/^<p>Kode<\/p><table/);
  });

  it("is added once", () => {
    const once = withTuliFooter({ html: "<p>x</p>", text: "x" });
    expect(withTuliFooter(once)).toBe(once);
  });
});
