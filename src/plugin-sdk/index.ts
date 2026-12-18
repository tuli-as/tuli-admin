// @tuli/plugin-sdk: det en plugin kan bygge på (docs/plugins.md, fase 6). En plugin laget med SDK-en importerer bare
// herfra (og fra noen få npm-pakker, se src/plugins/sdk-check.ts), aldri fra kjernen. Da kan kjernen endres uten at
// pluginen slutter å virke, og eieren ser hva den får tilgang til.
//
//   @tuli/plugin-sdk           manifestet (plugin.ts). Ren kode, uten server og React.
//   @tuli/plugin-sdk/admin     menypunktet, kortet på Funksjoner og listen «Før kundene kan bruke den» (admin.ts)
//   @tuli/plugin-sdk/site      seksjonene og lenkene på nettsiden (site.ts)
//   @tuli/plugin-sdk/blocks    hvordan seksjonene tegnes (blocks.tsx)
//   @tuli/plugin-sdk/server    bedriften, roller, innstillinger, Oversikt, varsler i admin og jobber (bare på serveren)
//   @tuli/plugin-sdk/ui        delene admin-sidene er laget av
//
// Det under krever en tilgang i manifestet (`access`), som eieren ser når pluginen slås på:
//
//   @tuli/plugin-sdk/db        data       databasen til bedriften
//   @tuli/plugin-sdk/customers kunder     kunden som er logget inn
//   @tuli/plugin-sdk/email     epost      e-post fra bedriften
//   @tuli/plugin-sdk/push      varsler    varsler til telefonene i Tuli-appen
//   @tuli/plugin-sdk/payments  betaling   å ta betalt på nett
//   @tuli/plugin-sdk/tools     ai         verktøy for AI-assistenter
//   @tuli/plugin-sdk/http      nett       andre tjenester på nettet
//
// Nøklene og hemmelighetene til bedriften (Stripe, Vipps, databasen, e-post) ligger i kjernen, og finnes ikke her.

export { definePlugin } from "@/plugins/define";
export type { PluginManifest, PluginPushKind, PluginScope, PluginSearchItem } from "@/plugins/define";
export { ACCESS, SDK_VERSION, type Access } from "@/plugins/access";
export { formatPrice, slugify } from "@/lib/utils";
export { addDays, formatMinutes, osloParts, osloToUtc, parseTime, TIME_ZONE } from "@/lib/booking/time";
