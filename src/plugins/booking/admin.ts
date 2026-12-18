import { CalendarDays } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live, payment, some, serviceWords } from "../ready";

export default definePluginAdmin({
  id: "booking",
  menu: [
    { href: "/admin/booking", label: "Timebestilling", short: "Timer", icon: CalendarDays, primary: 3 },
  ],
  card: {
    // The menu's word (simulering 2026-12-01: the card said «Heter «Booking» i menyen», the menu «Timebestilling»)
    label: "Timebestilling",
    title: "Timebestilling på nett",
    text: "Kundene bestiller time på nett, og dere ser timene i kalenderen.",
    icon: CalendarDays,
    tone: ["#DCEBFA", "#1B4F8A"],
    menu: "Timebestilling, i menyen",
    site: "«Bestill time» i menyen og på forsiden",
    open: { href: "/admin/booking", label: "Åpne Timebestilling" },
    view: "/bestill",
  },
  ready: (r, { services }) => {
    const { lower, one } = serviceWords(services);
    return [
      some(r.staff, "Legg inn hvem kundene bestiller hos", (n) => `${n} ${n === 1 ? "person" : "personer"} å bestille hos`, "/admin/booking/oppsett"),
      some(r.services, `Legg inn ${lower} med tid og pris`, (n) => `${n} ${n === 1 ? one : lower} å bestille`, "/admin/booking/oppsett"),
      payment(r, true),
      live(r),
    ];
  },
});
