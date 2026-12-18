import { Sparkles } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { some, serviceWords } from "../ready";

export default definePluginAdmin({
  id: "treatments",
  menu: [
    { href: "/admin/behandlinger", label: "Behandlinger", icon: Sparkles, servicesLabel: true },
  ],
  card: {
    label: "Behandlinger",
    title: "Prisliste for behandlinger",
    text: "Behandlinger og priser på nettsiden. Slås på sammen med booking.",
    icon: Sparkles,
    tone: ["#EDE6F7", "#5B2E9E"],
    menu: "Behandlinger, i menyen",
    site: "Behandlinger i menyen og på forsiden, med priser",
    open: { href: "/admin/behandlinger", label: "Åpne Behandlinger" },
    view: "/behandlinger",
  },
  // Named the business's way: «Tjenester» for a salon (words.ts)
  namedCard: (f, services) => ({
    ...f,
    label: services,
    title: `Prisliste for ${services.toLowerCase()}`,
    text: `${services} og priser på nettsiden. Slås på sammen med booking.`,
    menu: `${services}, i menyen`,
    site: `${services} i menyen og på forsiden, med priser`,
    open: { ...f.open, label: `Åpne ${services}` },
  }),
  ready: (r, { services }) => [some(r.treatments, `Legg inn ${serviceWords(services).lower} med priser`, (n) => `${n} på prislisten`, "/admin/behandlinger")],
});
