import { definePlugin } from "../define";

export default definePlugin({
  id: "pages",
  label: "Egne sider",
  description: "Sider i tillegg til forsiden, laget fra maler.",
  selfServe: 1,
  area: "nettside",
  routes: ["/admin/sider"],
  search: [
    { label: "Mine sider", href: "/admin/sider", group: "Sider", words: "egne sider maler priser faq ansatte" },
  ],
  tables: ["pages"],
});
