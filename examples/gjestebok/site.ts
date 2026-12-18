import { definePluginSite } from "@tuli/plugin-sdk/site";

// Seksjonen på forsiden (tegnes i blocks.tsx) og lenkene i menyen. Eieren kan flytte, skjule og skrive om dem.

export default definePluginSite({
  id: "gjestebok",
  blocks: {
    gjestebok: {
      label: "Gjestebok",
      text: "De tre nyeste hilsenene.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/gjestebok", label: "Gjestebok" },
      order: 90,
      home: 90,
    },
  },
  links: {
    option: { label: "Gjestebok", href: "/gjestebok", order: 90 },
    nav: { label: "Gjestebok", href: "/gjestebok", order: 90 },
  },
});
