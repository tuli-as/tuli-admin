import { Gift } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live, payment } from "../ready";

export default definePluginAdmin({
  id: "giftCards",
  menu: [
    { href: "/admin/gavekort", label: "Gavekort", icon: Gift, primary: 7 },
  ],
  card: {
    label: "Gavekort",
    title: "Gavekort på nett",
    text: "Digitale gavekort som kan brukes hos dere og i nettbutikken.",
    icon: Gift,
    tone: ["#F6D5E3", "#8A1F4E"],
    menu: "Gavekort, under Salg",
    site: "Gavekort i menyen og på forsiden, og kjøp på nett",
    open: { href: "/admin/gavekort", label: "Åpne Gavekort" },
    view: "/gavekort",
  },
  ready: (r) => [payment(r), live(r)],
});
