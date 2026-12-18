import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "instagram",
  blocks: {
    instagram: {
      label: "Instagram",
      text: "De nyeste innleggene deres på Instagram.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/nettside", label: "Nettside" },
      order: 12,
    },
  },
});
