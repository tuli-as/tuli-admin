import { definePlugin } from "@tuli/plugin-sdk";

// Manifestet: det Tuli må vite om pluginen. Ren kode, uten React og server, fordi proxyen og menyen også leser det.
// Veiledningen står i docs/lag-en-plugin.md.

export default definePlugin({
  // Lagres hos bedriftene når den slås på, så den endres aldri. Tabellene begynner med den (gjestebok_…).
  id: "gjestebok",
  label: "Gjestebok",
  description: "Hilsener fra besøkende, som vises på nettsiden når bedriften har godkjent dem.",
  sdk: 1,
  publisher: "Tuli (eksempel)",
  // Nøyaktig de delene av SDK-en den bruker. Eieren ser dem på Funksjoner før den slås på.
  access: ["data", "varsler", "ai"],
  // Ett punkt i personvernerklæringen på nettsiden til bedriften, fordi den lagrer navnet til besøkende
  privacy: "Navnet og hilsenen du skriver i gjesteboken. De vises på nettsiden når vi har godkjent dem, og vi sletter dem når du ber om det.",
  // Eieren slår den på selv; tallet er plassen i listen
  selfServe: 90,
  // Den som ikke har dette området i admin, ser verken siden eller varslene
  area: "kunder",
  // Adressene er stengt når den er av
  routes: ["/gjestebok", "/admin/gjestebok"],
  search: [{ label: "Gjestebok", href: "/admin/gjestebok", group: "Sider", words: "hilsener besøkende" }],
  push: [{ id: "gjestebok", label: "Nye hilsener i gjesteboken", area: "kunder", channel: "kunder", order: 90 }],
  scopes: [{ id: "gjestebok:les", area: "kunder", label: "Se hvor mange hilsener i gjesteboken som venter", order: 90 }],
  migrations: true,
});
