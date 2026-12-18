import { definePlugin } from "../define";
import { SALG_LES } from "../shared-scopes";

export default definePlugin({
  id: "shop",
  label: "Nettbutikk",
  description: "Varer, kategorier, merker, handlekurv, kassen på nettsiden (betalingen, ikke kassa i lokalet), frakt og ordrer.",
  selfServe: 2,
  area: "salg",
  cart: true,
  account: true,
  routes: ["/produkter", "/kategorier", "/merker", "/handlekurv", "/kasse", "/frakt-og-retur", "/konto/ordrer", "/api/products", "/admin/ordrer", "/admin/produkter", "/admin/frakt"],
  customers: true,
  takesPayment: true,
  paidOnline: { text: "nettbutikken", order: 1 },
  search: [
    { label: "Produkter", href: "/admin/produkter", group: "Sider", words: "varer lager" },
    { label: "Nytt produkt", href: "/admin/produkter/ny", group: "Sider", words: "legg inn vare" },
    { label: "Ordrer", href: "/admin/ordrer", group: "Sider", words: "bestillinger sending pakker" },
    { label: "Frakt", href: "/admin/frakt", group: "Innstillinger", words: "fraktpris levering bring postnord henting" },
  ],
  push: [
    { id: "ordre", label: "Nye ordrer", area: "salg", channel: "salg", order: 1, drift: "bedrift-salg" },
    { id: "ikke-sendt", label: "Ordrer som ikke er sendt etter et døgn", area: "salg", channel: "salg", order: 3 },
    { id: "lager", label: "Lite igjen og utsolgt", area: "salg", channel: "salg", order: 4 },
  ],
  scopes: [SALG_LES],
  tables: ["brands", "categories", "products", "product_variants", "orders", "order_items", "product_stats"],
});
