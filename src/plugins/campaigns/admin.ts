import { BadgePercent, Megaphone } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { some } from "../ready";

export default definePluginAdmin({
  id: "campaigns",
  menu: [
    { href: "/admin/kampanjer", label: "Kampanjer", icon: BadgePercent },
  ],
  card: {
    label: "Kampanjer",
    title: "Kampanjer og tilbud",
    text: "Tidsbegrensede tilbud på behandlinger, varer og gavekort.",
    icon: Megaphone,
    tone: ["#FFF0C2", "#6B4A00"],
    menu: "Kampanjer, under Markedsføring",
    site: "Kampanjene på forsiden, og egen side for behandlinger",
    open: { href: "/admin/kampanjer", label: "Åpne Kampanjer" },
  },
  namedCard: (f, services) => ({ ...f, site: f.site?.replace("behandlinger", services.toLowerCase()) }),
  ready: (r) => [some(r.campaigns, "Lag den første kampanjen", (n) => `${n} ${n === 1 ? "kampanje" : "kampanjer"}`, "/admin/kampanjer")],
});
