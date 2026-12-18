import { definePlugin } from "../define";

export default definePlugin({
  id: "courses",
  label: "Kurs og arrangementer",
  description: "Kurs og arrangementer med plasser, betaling ved påmelding og venteliste (src/lib/courses, docs/kurs.md).",
  selfServe: 5,
  area: "timer",
  account: true,
  routes: ["/kurs", "/konto/kurs", "/api/kurs", "/admin/kurs"],
  takesPayment: true,
  paidOnline: { text: "kurs", order: 4 },
  search: [
    { label: "Kurs og arrangementer", href: "/admin/kurs", group: "Sider", words: "kurs påmelding venteliste" },
  ],
  push: [{ id: "kurs", label: "Påmeldinger til kurs", area: "timer", channel: "timer", order: 9, drift: "bedrift-bestilling" }],
  tables: ["courses", "course_sessions", "course_signups"],
});
