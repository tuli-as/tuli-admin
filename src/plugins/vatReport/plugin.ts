import { definePlugin } from "../define";

export default definePlugin({
  id: "vatReport",
  label: "MVA-rapport",
  description: "Salg og mva for hver periode, som CSV til regnskapsføreren.",
  selfServe: 12,
  area: "statistikk",
  routes: ["/admin/rapport"],
  search: [
    { label: "MVA-rapport", href: "/admin/rapport", group: "Sider", words: "mva regnskap csv" },
  ],
});
