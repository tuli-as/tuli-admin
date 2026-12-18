import { Package, Receipt, Truck } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live, payment, some } from "../ready";

export default definePluginAdmin({
  id: "shop",
  menu: [
    { href: "/admin/produkter", label: "Produkter", icon: Package, primary: 5 },
    { href: "/admin/ordrer", label: "Ordrer", icon: Receipt, primary: 2 },
    { href: "/admin/frakt", label: "Frakt", icon: Truck, selfServe: true },
  ],
  card: {
    label: "Nettbutikk",
    title: "Nettbutikk",
    text: "Selg varer på nett. Dere legger inn varene, setter frakten og tar betalt med kort. Vipps kommer.",
    icon: Package,
    tone: ["#DCEBDD", "#1F5A3F"],
    menu: "Salg: Produkter, Ordrer og Frakt",
    site: "Nettbutikk i menyen, varer på forsiden, handlekurv og kasse",
    open: { href: "/admin/produkter", label: "Åpne Produkter" },
    view: "/produkter",
  },
  ready: (r) => [
    some(r.products, "Legg inn varene", (n) => `${n} ${n === 1 ? "vare" : "varer"} lagt inn`, "/admin/produkter"),
    { label: r.shipping ? "Fraktprisen er satt" : "Sett fraktprisen", done: r.shipping, href: "/admin/frakt" },
    // Not needed to sell, but without it every parcel gets one default weight (Ryan 2026-11-29)
    ...(r.products > 0
      ? [{ label: r.noWeight ? `${r.noWeight} ${r.noWeight === 1 ? "vare mangler" : "varer mangler"} vekt, for riktig frakt` : "Alle varene har vekt", done: r.noWeight === 0, href: "/admin/produkter", optional: true as const }]
      : []),
    payment(r),
    live(r),
  ],
});
