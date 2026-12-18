import { definePlugin } from "../define";

export default definePlugin({
  id: "club",
  label: "Kundeklubb og bonus",
  description: "Kundeklubb med medlemmer, fordeler og bonus.",
  selfServe: 7,
  area: "kunder",
  account: true,
  routes: ["/kundeklubb", "/admin/bonus"],
  customers: true,
  search: [
    { label: "Bonus og kundeklubb", href: "/admin/bonus", group: "Innstillinger", words: "kundeklubb medlem poeng" },
  ],
  tables: ["club_members", "bonus_transactions"],
});
