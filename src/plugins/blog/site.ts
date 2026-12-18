import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "blog",
  blocks: {
    blogg: {
      label: "Siste fra bloggen",
      text: "De tre nyeste artiklene.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/blogg", label: "Blogg" },
      order: 8,
      home: 8,
    },
  },
  links: {
    option: { label: "Blogg", href: "/blogg", order: 10 },
    footer: { href: "/blogg", label: "Blogg", order: 6 },
  },
});
