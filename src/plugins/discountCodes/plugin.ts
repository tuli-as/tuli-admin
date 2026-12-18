import { definePlugin } from "../define";

export default definePlugin({
  id: "discountCodes",
  label: "Rabattkoder",
  description: "Koder kundene bruker i nettbutikkens handlekurv.",
  selfServe: 11,
  needs: "shop",
  area: "salg",
  routes: ["/admin/rabattkoder"],
  search: [
    { label: "Rabattkoder", href: "/admin/rabattkoder", group: "Sider", words: "kode rabatt kupong" },
  ],
  tables: ["discount_codes"],
});
