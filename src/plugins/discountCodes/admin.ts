import { Percent } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { some } from "../ready";

export default definePluginAdmin({
  id: "discountCodes",
  menu: [
    { href: "/admin/rabattkoder", label: "Rabattkoder", icon: Percent },
  ],
  card: {
    label: "Rabattkoder",
    title: "Rabattkoder i nettbutikken",
    text: "Koder kundene bruker i nettbutikken.",
    icon: Percent,
    tone: ["#FFE9C7", "#7A4A0A"],
    menu: "Rabattkoder, under Salg",
    site: "Felt for rabattkode i handlekurven",
    open: { href: "/admin/rabattkoder", label: "Åpne Rabattkoder" },
  },
  ready: (r, { modules }) => [
    { label: modules.shop ? "Nettbutikken er på" : "Slå på nettbutikken", done: Boolean(modules.shop), href: "/admin/funksjoner/alle#shop" },
    some(r.codes, "Lag den første koden", (n) => `${n} ${n === 1 ? "kode" : "koder"} laget`, "/admin/rabattkoder"),
  ],
});
