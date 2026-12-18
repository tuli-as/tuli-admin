import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "campaigns",
  blocks: {
    kampanjer: {
      label: "Kampanjer",
      text: "Kampanjene som er aktive akkurat nå.",
      // Not only on treatments any more: sales on the shop's goods are campaigns too (Ryan 2026-11-29)
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/kampanjer", label: "Kampanjer" },
      order: 7,
      home: 5,
    },
  },
  links: {
    option: { label: "Kampanjer", href: "/kampanjer/behandlinger", order: 9 },
  },
});
