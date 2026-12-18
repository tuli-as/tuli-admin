import { BookHeart } from "lucide-react";
import { definePluginAdmin, live } from "@tuli/plugin-sdk/admin";

// Menypunktet, kortet på Funksjoner og veiledningen eieren ser der. Leses også i nettleseren: ingen data her.

export default definePluginAdmin({
  id: "gjestebok",
  menu: [{ href: "/admin/gjestebok", label: "Gjestebok", icon: BookHeart }],
  card: {
    label: "Gjestebok",
    title: "Gjestebok for besøkende",
    text: "Besøkende skriver en hilsen, og den vises når dere har godkjent den.",
    icon: BookHeart,
    tone: ["#F6D5E3", "#8A1F4E"],
    menu: "Gjestebok, i menyen",
    site: "«Gjestebok» i menyen, og de nyeste hilsenene på forsiden",
    open: { href: "/admin/gjestebok", label: "Åpne Gjestebok" },
    view: "/gjestebok",
  },
  guide: {
    steps: [{ text: "Slå på Gjestebok." }, { text: "Godkjenn hilsenene dere vil vise.", href: "/admin/gjestebok" }],
    customers: "Besøkende skriver navn og en hilsen på Gjestebok-siden. Ingen andre ser den før dere har godkjent den.",
    tips: ["Dere kan slette en hilsen når som helst, også hvis den som skrev den, ber om det."],
  },
  ready: (r) => [live(r)],
});
