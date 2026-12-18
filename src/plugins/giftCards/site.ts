import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "giftCards",
  blocks: {
    gavekort: {
      label: "Gavekort",
      text: "Et felt som sender kundene til gavekortene.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/gavekort", label: "Gavekort" },
      page: { label: "Gavekort", href: "/gavekort" },
      order: 5,
      home: 6,
    },
  },
  links: {
    option: { label: "Gavekort", href: "/gavekort", order: 7 },
    nav: { label: "Gavekort", href: "/gavekort", order: 3 },
    footer: { href: "/gavekort", label: "Gavekort", order: 5 },
  },
  texts: {
    page: { label: "Gavekort", href: "/gavekort" },
    fields: [
      { key: "gavekort.tittel", label: "Overskrift" },
      { key: "gavekort.text", label: "Tekst under overskriften", hint: "«Gyldig i … år» kommer etter av seg selv.", rows: 3 },
      { key: "gavekort.bilde", label: "Bilde ved overskriften", image: true },
      { key: "gavekort.bruk", label: "Under «Bruk det»", hint: "Hvor og hvordan gavekortet brukes." },
      { key: "gavekort.sted", label: "Hvor gavekortet kan kjøpes i butikken", hint: "Som i «kjøpe gavekort hos oss»." },
      { key: "gavekort.description", label: "Beskrivelse i Google", hint: "Vises i søkeresultatet.", rows: 2 },
    ],
  },
});
