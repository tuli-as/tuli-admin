import { definePlugin } from "../define";

export default definePlugin({
  id: "newsletter",
  label: "Nyhetsbrev",
  description: "Nyhetsbrev på e-post til kunder som har sagt ja. Å melde seg av virker alltid.",
  selfServe: 9,
  area: "kunder",
  routes: ["/nyhetsbrev", "/api/nyhetsbrev", "/admin/nyhetsbrev"],
  openRoutes: ["/nyhetsbrev/avmeld", "/api/nyhetsbrev/avmeld"],
  customers: true,
  search: [
    { label: "Nyhetsbrev", href: "/admin/nyhetsbrev", group: "Sider", words: "e-post epost utsending abonnenter" },
  ],
  tables: ["newsletters", "newsletter_recipients", "newsletter_subscribers"],
});
