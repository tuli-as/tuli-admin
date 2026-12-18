import { Coins, Users } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live } from "../ready";

export default definePluginAdmin({
  id: "club",
  menu: [
    { href: "/admin/bonus", label: "Bonus", icon: Coins },
  ],
  card: {
    label: "Kundeklubb",
    title: "Kundeklubb med bonus",
    text: "Medlemmer med fordeler og bonus.",
    icon: Users,
    tone: ["#FCE3DE", "#9B2C1C"],
    menu: "Bonus, under Markedsføring",
    site: "Kundeklubben i menyen og på forsiden",
    open: { href: "/admin/bonus", label: "Åpne Bonus" },
    view: "/kundeklubb",
  },
  ready: (r) => [live(r)],
});
