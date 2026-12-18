import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "courses",
  blocks: {
    kurs: {
      label: "Kurs",
      text: "De neste kursene og arrangementene, med ledige plasser og påmelding.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/kurs", label: "Kurs" },
      order: 4,
      home: 3,
    },
  },
  links: {
    option: { label: "Kurs", href: "/kurs", order: 11 },
    nav: { label: "Kurs", href: "/kurs", order: 5 },
  },
});
