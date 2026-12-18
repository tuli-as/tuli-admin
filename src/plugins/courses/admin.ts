import { GraduationCap } from "lucide-react";
import { definePluginAdmin } from "../define-admin";
import { live, payment, some } from "../ready";

export default definePluginAdmin({
  id: "courses",
  menu: [
    { href: "/admin/kurs", label: "Kurs", icon: GraduationCap, primary: 4 },
  ],
  card: {
    label: "Kurs og arrangementer",
    title: "Kurs og arrangementer med påmelding",
    text: "Kurs, kurskvelder og faste timer med et antall plasser. Deltakerne betaler når de melder seg på, og det er venteliste når det er fullt.",
    icon: GraduationCap,
    tone: ["#FCEBD9", "#8A4B12"],
    menu: "Kurs, i menyen",
    site: "«Kurs» i menyen og de neste kursene på forsiden",
    open: { href: "/admin/kurs", label: "Åpne Kurs" },
    view: "/kurs",
  },
  ready: (r) => [some(r.courses, "Lag og publiser det første kurset", (n) => `${n} ${n === 1 ? "kurs" : "kurs"} publisert`, "/admin/kurs/ny"), payment(r, true), live(r)],
});
