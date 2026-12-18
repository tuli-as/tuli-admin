import { definePlugin } from "../define";

export default definePlugin({
  id: "blog",
  label: "Blogg",
  description: "Artikler på nettsiden.",
  selfServe: 10,
  area: "nettside",
  routes: ["/blogg", "/admin/blogg"],
  search: [
    { label: "Blogg", href: "/admin/blogg", group: "Sider", words: "artikler innlegg seo" },
  ],
  tables: ["articles"],
});
