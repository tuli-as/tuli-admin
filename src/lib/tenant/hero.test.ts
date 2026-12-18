import { describe, expect, it } from "vitest";
import { heroAsElements } from "./site-design";
import type { TenantModules } from "./types";

const modules = { shop: true, booking: false } as TenantModules;

describe("the hero as elements", () => {
  it("turns a hero from before into its title, text and buttons, then what was added", () => {
    const out = heroAsElements(
      { title: "Hei", text: "Velkommen", looks: { title: { size: "l" } }, buttons: [{ label: "Kontakt", href: "/kontakt" }, { label: "Les", href: "https://example.com" }], elements: [{ id: "x", kind: "tekst", text: "Mer" }] },
      { brandName: "Firma", modules }
    );
    expect(out.map((e) => e.id)).toEqual(["hero-tittel", "hero-tekst", "hero-knapp-0", "hero-knapp-1", "x"]);
    expect(out[0]).toMatchObject({ kind: "tekst", text: "Hei", look: { size: "l", tag: "h1" } });
    // The first filled, the second with a border, as before
    expect(out[2]).toMatchObject({ kind: "knapp", variant: undefined });
    expect(out[3]).toMatchObject({ kind: "knapp", variant: "kant" });
  });

  it("uses the name, the tagline and the default buttons when nothing is chosen", () => {
    const out = heroAsElements({}, { brandName: "Firma", tagline: "Frisør i Oslo", modules });
    expect(out.map((e) => (e.kind === "tekst" ? e.text : e.kind === "knapp" ? e.label : e.kind))).toEqual(["Firma", "Frisør i Oslo", "Se nettbutikken", "Kontakt oss"]);
  });

  it("keeps a hero that is already elements as it is", () => {
    const elements = [{ id: "a", kind: "knapp" as const, label: "Book", href: "/bestill" }];
    expect(heroAsElements({ ordered: true, title: "ignored", elements }, { brandName: "Firma", modules })).toEqual(elements);
  });
});
