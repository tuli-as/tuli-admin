import { describe, expect, it } from "vitest";
import { cityOf, copyText } from "./copy";
import { readableOn, brandStyle, darken } from "./brand-style";

const OWN_COPY = {
  "kontakt.description": "Kontakt {brand}, hudklinikk i Eksempelbyen. Ring {phone}, send e-post eller bestill time på nett.",
  "gavekort.description": "Gi bort en behandling fra oss. Digitalt gavekort fra {min} kr, gyldig i {years} år.",
};

describe("texts per business", () => {
  it("reads the city from the address", () => {
    expect(cityOf("Eksempelveien 2, 2317 Hamar")).toBe("Hamar");
    expect(cityOf("Storgata 1, 0155 Oslo")).toBe("Oslo");
    expect(cityOf("")).toBe("");
  });

  it("uses the business's own text, or the neutral default, with the values filled in", () => {
    expect(copyText({ copy: OWN_COPY }, "kontakt.description", { brand: "Linde", phone: "22 22 22 22" })).toBe(
      "Kontakt Linde, hudklinikk i Eksempelbyen. Ring 22 22 22 22, send e-post eller bestill time på nett."
    );
    expect(copyText({}, "kontakt.description", { brand: "Linde", phone: "22 22 22 22" })).toBe("Kontakt Linde. Ring 22 22 22 22, send e-post eller bestill time på nett.");
    expect(copyText({}, "gavekort.description", { brand: "Linde", min: 300, years: 2 })).toBe("Gi bort et gavekort fra Linde. Digitalt gavekort fra 300 kr, gyldig i 2 år.");
  });

  it("fills in numbers in the business's own gift card text", () => {
    expect(copyText({ copy: OWN_COPY }, "gavekort.description", { min: 500, years: 1 })).toBe("Gi bort en behandling fra oss. Digitalt gavekort fra 500 kr, gyldig i 1 år.");
  });
});

describe("the standard template", () => {
  it("picks readable text on the business's colour", () => {
    expect(readableOn("#287351")).toBe("#ffffff");
    expect(readableOn("#f6f4ee")).toBe("#1c1917");
    expect(brandStyle("#287351")).toMatchObject({ "--primary": "#287351", "--primary-foreground": "#ffffff" });
    expect(darken("#287351", 0.5)).toBe("#143a29");
    expect(brandStyle("red")).toBeUndefined();
    expect(brandStyle(undefined)).toBeUndefined();
  });
});
