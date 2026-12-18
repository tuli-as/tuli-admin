import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "club",
  blocks: {
    kundeklubb: {
      label: "Kundeklubb",
      text: "Et felt som inviterer til å bli medlem.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/bonus", label: "Bonus" },
      page: { label: "Medlem", href: "/kundeklubb" },
      order: 6,
      home: 7,
    },
  },
  links: {
    option: { label: "Kundeklubb", href: "/kundeklubb", order: 8 },
    nav: { label: "Medlem", href: "/kundeklubb", order: 4 },
    footer: { href: "/kundeklubb", label: "Kundeklubb", order: 4 },
  },
  texts: {
    page: { label: "Kundeklubb", href: "/kundeklubb" },
    fields: [
      { key: "kundeklubb.intro", label: "Tekst under overskriften", hint: "Overskriften er navnet på kundeklubben (Bonus).", rows: 3 },
      { key: "kundeklubb.bilde", label: "Bilde ved overskriften", image: true },
      { key: "kundeklubb.fordeler", label: "Fordelene", hint: "Én per linje, med tittelen og teksten skilt av |, for eksempel «Nyheter først | Du hører om nyheter før alle andre». Lov bare det dere faktisk gir.", rows: 4 },
      { key: "kundeklubb.vilkar", label: "Liten skrift under fordelene", rows: 2 },
      { key: "kundeklubb.medlem", label: "Til den som er medlem", rows: 2 },
      { key: "kundeklubb.description", label: "Beskrivelse i Google", hint: "Vises i søkeresultatet.", rows: 2 },
    ],
  },
});
