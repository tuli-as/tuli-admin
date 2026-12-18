import { definePlugin } from "../define";

export default definePlugin({
  id: "booking",
  label: "Booking",
  description: "Timebestilling på nett med kalender for de ansatte (src/lib/booking).",
  selfServe: 3,
  follows: "treatments",
  area: "timer",
  account: true,
  routes: ["/bestill", "/konto/timer", "/api/booking", "/admin/booking"],
  customers: true,
  takesPayment: true,
  paidOnline: { text: "timebestillingen", order: 2 },
  search: [
    { label: "Timebestilling", href: "/admin/booking", group: "Sider", words: "booking timer kalender avtaler" },
    { label: "Oppsett av timebestilling", href: "/admin/booking/oppsett", group: "Innstillinger", words: "ansatte behandlere åpningstider stengt fravær regler" },
  ],
  push: [
    { id: "time", label: "Nye timer", area: "timer", channel: "timer", order: 6, drift: "bedrift-bestilling" },
    { id: "avbestilling", label: "Avbestilte timer", area: "timer", channel: "timer", order: 7 },
    { id: "morgen", label: "Morgenoversikt: dagens timer", area: "timer", channel: "rapporter", order: 8 },
  ],
  scopes: [
    { id: "timer:les", area: "timer", label: "Se tjenestene, ledige tider og timene", order: 1 },
    { id: "timer:endre", area: "timer", label: "Bestille, flytte og avbestille timer (ikke timer som er betalt på nett)", order: 2 },
  ],
  tables: ["staff_shifts", "staff_hours", "staff_absences", "closed_days", "resources", "booking_services", "service_requirements", "staff_services", "bookings", "booking_resources"],
});
