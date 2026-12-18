import { Newspaper } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { some } from "../ready";

export default definePluginAdmin({
  id: "blog",
  menu: [
    { href: "/admin/blogg", label: "Blogg", icon: Newspaper },
  ],
  card: {
    label: "Blogg",
    title: "Blogg med artikler",
    text: "Artikler på nettsiden.",
    icon: Newspaper,
    tone: ["#E6EBD5", "#4A5A20"],
    menu: "Blogg, under Nettside",
    site: "Bloggen, og de nyeste artiklene på forsiden",
    open: { href: "/admin/blogg", label: "Åpne Blogg" },
    view: "/blogg",
  },
  ready: (r) => [some(r.articles, "Publiser den første artikkelen", (n) => `${n} ${n === 1 ? "artikkel" : "artikler"} publisert`, "/admin/blogg")],
});
