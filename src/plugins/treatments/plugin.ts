import { definePlugin } from "../define";

export default definePlugin({
  id: "treatments",
  label: "Behandlinger",
  description: "Behandlinger og priser på nettsiden. Slås på sammen med booking.",
  selfServe: 4,
  area: "timer",
  routes: ["/behandlinger", "/kampanjer/behandlinger", "/admin/behandlinger"],
  search: [
    { label: "Tjenester og behandlinger", href: "/admin/behandlinger", group: "Sider", words: "prisliste priser behandlinger tjenester" },
  ],
  tables: ["treatment_categories", "treatments"],
});
