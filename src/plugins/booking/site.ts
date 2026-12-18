import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "booking",
  blocks: {
    bestill: {
      label: "Bestill time",
      text: "Et felt som sender kundene til timebestillingen.",
      single: true,
      fields: ["title", "text"],
      admin: { href: "/admin/booking", label: "Booking" },
      order: 3,
      home: 2,
    },
  },
  links: {
    option: { label: "Bestill time", href: "/bestill", order: 4 },
  },
});
