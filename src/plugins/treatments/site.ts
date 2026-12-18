import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "treatments",
  blocks: {
    behandlinger: {
      label: "Behandlinger",
      text: "Kategoriene deres med priser fra, hentet fra Behandlinger.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/behandlinger", label: "Behandlinger" },
      page: { label: "Behandlinger", href: "/behandlinger" },
      order: 1,
      home: 1,
    },
  },
  links: {
    option: { label: "Behandlinger", href: "/behandlinger", order: 5 },
    nav: { label: "Behandlinger", href: "/behandlinger", order: 1 },
    footer: { href: "/behandlinger", label: "Behandlinger", order: 1 },
  },
  texts: {
    page: { label: "Behandlinger", href: "/behandlinger" },
    fields: [
      { key: "behandlinger.eyebrow", label: "Liten tekst over overskriften" },
      { key: "behandlinger.notater", label: "Godt å vite", hint: "Under behandlingene, for eksempel en aldersgrense. Tom linje mellom avsnittene, og lenker som [tekst](/side).", rows: 5 },
      { key: "behandlinger.notater.liten", label: "Liten skrift under «Godt å vite»", rows: 2 },
      { key: "behandlinger.usikker", label: "Under «Usikker på hva som passer deg?»", rows: 2 },
      { key: "behandlinger.usikker.knapp", label: "Knappen der" },
      { key: "behandlinger.description", label: "Beskrivelse i Google", hint: "Vises i søkeresultatet.", rows: 2 },
    ],
  },
});
