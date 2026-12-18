import { FileText } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { some } from "../ready";

export default definePluginAdmin({
  id: "pages",
  menu: [
    { href: "/admin/sider", label: "Mine sider", icon: FileText },
  ],
  card: {
    label: "Mine sider",
    title: "Flere sider på nettsiden",
    text: "Sider i tillegg til forsiden, laget fra maler: Om oss, priser, spørsmål og svar, ansatte og mer.",
    icon: FileText,
    tone: ["#E8DCC6", "#5A4A2E"],
    menu: "Mine sider, under Nettside",
    site: "Sidene dere lager, i menyen",
    open: { href: "/admin/sider", label: "Åpne Sider" },
  },
  ready: (r) => [some(r.pages, "Lag den første siden", (n) => `${n} ${n === 1 ? "side" : "sider"} laget`, "/admin/sider")],
});
