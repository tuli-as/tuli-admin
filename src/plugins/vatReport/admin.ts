import { FileSpreadsheet } from "lucide-react";
import { definePluginAdmin } from "../define-admin";

export default definePluginAdmin({
  id: "vatReport",
  menu: [
    { href: "/admin/rapport", label: "MVA-rapport", icon: FileSpreadsheet },
  ],
  card: {
    label: "MVA-rapport",
    title: "MVA-rapport til regnskapet",
    text: "Salg og MVA per periode, til regnskapet.",
    icon: FileSpreadsheet,
    tone: ["#E3E8F6", "#2B3F8A"],
    menu: "MVA-rapport, under Statistikk",
    open: { href: "/admin/rapport", label: "Åpne MVA-rapport" },
  },
});
