import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "shop",
  blocks: {
    produkter: {
      label: "Produkter",
      text: "Utvalgte varer fra nettbutikken.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/produkter", label: "Produkter" },
      page: { label: "Nettbutikk", href: "/produkter" },
      order: 2,
      home: 4,
    },
    // Ryan 2026-11-26: what a customer's home page had, for every business
    merker: {
      label: "Merker",
      text: "Merkene dere selger, i en rad som ruller, med lenke til hvert merke.",
      single: true,
      fields: [],
      admin: { href: "/admin/produkter", label: "Produkter" },
      order: 9,
    },
    utstilling: {
      label: "Produktutstilling",
      text: "Utvalgte produkter som byttes mens man ruller, i hver sin farge. Skriv {antall} i overskriften for antallet.",
      single: true,
      fields: ["title", "text", "button"],
      admin: { href: "/admin/produkter", label: "Produkter" },
      order: 10,
    },
  },
  links: {
    option: { label: "Nettbutikk", href: "/produkter", order: 6 },
    nav: { label: "Nettbutikk", href: "/produkter", order: 2 },
  },
});
