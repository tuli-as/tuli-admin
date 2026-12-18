import { describe, expect, it } from "vitest";
import { fromBuilder, type BuilderSite } from "./builder-input";

// A customer's site as the builder holds it: publishing it threw away the
// design once, because fromBuilder did not read these fields (2026-11-27)
const site = {
  content: {
    hero: {
      ordered: true,
      image: "/bilder/hero.webp",
      mobileImage: "/bilder/hero-mobil.webp",
      mobileStack: "#E8AE43",
      imageAlt: "Lyng i sola",
      video: "https://example.com/v.mp4",
      mobileVideo: "https://example.com/m.mp4",
      stamp: "/bilder/stempel.svg",
      shade: false,
      align: "midten",
      edge: "bolge",
      edgeColor: "#E2A73F",
      height: "hel",
      elements: [{ id: "hero-tittel", kind: "bilde", src: "/a.svg", mobileSrc: "/b.svg", heading: true }],
    },
    pages: [{ id: "side-garden", slug: "garden", title: "Lyngbø gård", blocks: [] }],
  },
  design: { font: "bodoni", text: "figtree", accent: "#B7780A", logo: "bred", buttonText: "store", footerLogo: "/e.svg", footerLinksTitle: "Utforsk", layout: "luftig", tones: { ink: "#1f1410", menu: "#E8AE43", line: "red", hemmelig: "#000000" }, footerText: "Lyngbø Gård\n2317 Hamar" },
  nav: { items: [{ label: "Sortene", href: "/#sortene", wide: true }, { label: "Gården", href: "/garden" }], cta: null, social: true, search: { label: "Søk blant sortene", href: "/#sortene" }, note: "Lyngbø Gård · Hamar" },
  social: {},
  themeColor: "#1f1410",
  logo: "/l.svg",
  tagline: "",
  phone: "",
  email: "",
  address: "",
  openingHours: "",
} as unknown as BuilderSite;

describe("fromBuilder", () => {
  it("keeps every hero choice the builder can make", () => {
    const hero = fromBuilder(site).content.hero!;
    expect(hero).toMatchObject({
      mobileImage: "/bilder/hero-mobil.webp",
      mobileStack: "#E8AE43",
      video: "https://example.com/v.mp4",
      mobileVideo: "https://example.com/m.mp4",
      stamp: "/bilder/stempel.svg",
      shade: false,
      align: "midten",
      edge: "bolge",
      edgeColor: "#E2A73F",
      height: "hel",
    });
    expect(hero.elements?.[0]).toMatchObject({ mobileSrc: "/b.svg" });
  });

  it("keeps the design and the menu's social links", () => {
    const input = fromBuilder(site);
    expect(input.design).toMatchObject({ font: "bodoni", text: "figtree", accent: "#B7780A", logo: "bred", buttonText: "store", footerLogo: "/e.svg", footerLinksTitle: "Utforsk" });
    expect(input.nav?.social).toBe(true);
  });

  it("keeps the layout «Rolig» and what the hero's picture shows", () => {
    const rolig = fromBuilder({ ...site, design: { ...site.design, layout: "rolig" } });
    expect(rolig.design.layout).toBe("rolig");
    expect(rolig.content.hero?.imageAlt).toBe("Lyng i sola");
  });

  it("keeps the layout «Luftig», its shades, and what the menu and the footer say", () => {
    const input = fromBuilder(site);
    expect(input.design).toMatchObject({ layout: "luftig", footerText: "Lyngbø Gård\n2317 Hamar" });
    // Only known shades, and only plain colours
    expect(input.design.tones).toEqual({ ink: "#1f1410", menu: "#e8ae43" });
    expect(input.nav?.items).toEqual([{ label: "Sortene", href: "/#sortene", wide: true }, { label: "Gården", href: "/garden" }]);
    expect(input.nav).toMatchObject({ search: { label: "Søk blant sortene", href: "/#sortene" }, note: "Lyngbø Gård · Hamar" });
  });

  it("keeps the changes to the functions' texts, and only text", () => {
    expect(fromBuilder({ ...site, texts: { "gavekort.tittel": "Gi bort", "gavekort.bruk": "", bad: 3 } }).texts).toEqual({ "gavekort.tittel": "Gi bort", "gavekort.bruk": "" });
    expect(fromBuilder(site).texts).toBeUndefined();
    expect(fromBuilder({ ...site, texts: {} }).texts).toBeUndefined();
  });
});
