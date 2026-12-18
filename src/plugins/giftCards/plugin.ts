import { definePlugin } from "../define";
import { SALG_LES } from "../shared-scopes";

export default definePlugin({
  id: "giftCards",
  label: "Gavekort",
  description: "Digitale gavekort som kan brukes hos bedriften og i nettbutikken.",
  selfServe: 6,
  area: "salg",
  routes: ["/gavekort", "/admin/gavekort"],
  customers: true,
  takesPayment: true,
  paidOnline: { text: "gavekort", order: 3 },
  search: [
    { label: "Gavekort", href: "/admin/gavekort", group: "Sider", words: "gave kort saldo" },
  ],
  push: [
    { id: "gavekort", label: "Gavekort solgt", area: "salg", channel: "salg", order: 2, drift: "bedrift-salg" },
    { id: "gavekort-utloper", label: "Gavekort som snart går ut", area: "salg", channel: "salg", order: 5 },
  ],
  scopes: [SALG_LES],
  tables: ["gift_cards", "gift_card_uses"],
});
