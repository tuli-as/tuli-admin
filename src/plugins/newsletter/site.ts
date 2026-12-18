import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "newsletter",
  blocks: {
    nyhetsbrev: {
      label: "Nyhetsbrev",
      text: "Påmelding til nyhetsbrevet med e-post, uten å bli medlem.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/nyhetsbrev", label: "Nyhetsbrev" },
      order: 11,
      home: 9,
    },
  },
});
