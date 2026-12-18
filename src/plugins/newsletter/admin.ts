import { Mail } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live, some } from "../ready";

export default definePluginAdmin({
  id: "newsletter",
  menu: [
    { href: "/admin/nyhetsbrev", label: "Nyhetsbrev", icon: Mail },
  ],
  card: {
    label: "Nyhetsbrev",
    title: "Nyhetsbrev på e-post",
    text: "E-post til kundene som har sagt ja til det.",
    icon: Mail,
    tone: ["#DFF1EE", "#0E5E54"],
    menu: "Nyhetsbrev, under Markedsføring",
    open: { href: "/admin/nyhetsbrev", label: "Åpne Nyhetsbrev" },
  },
  ready: (r) => [
    some(r.recipients, "Ingen har sagt ja til nyhetsbrev ennå", (n) => `${n} ${n === 1 ? "mottaker" : "mottakere"}`, "/admin/kunder"),
    { ...live(r), label: live(r).done ? "Nettsiden er live" : "Gå live, så nyhetsbrevet når kundene" },
  ],
});
