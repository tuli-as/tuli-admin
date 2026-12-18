import { definePlugin } from "../define";

export default definePlugin({
  id: "campaigns",
  label: "Kampanjer",
  description: "Kampanjer på nettsiden.",
  selfServe: 8,
  area: "kunder",
  routes: ["/kampanjer", "/admin/kampanjer"],
  search: [
    { label: "Kampanjer", href: "/admin/kampanjer", group: "Sider", words: "tilbud salg rabatt" },
  ],
  tables: ["treatment_campaigns"],
});
