# Lag en plugin

Veiledningen for den som skal lage en plugin til Tuli med `@tuli/plugin-sdk`. Eksempelet er `examples/gjestebok/`:
besøkende skriver en hilsen, bedriften godkjenner den, og den vises på nettsiden. Les det ved siden av denne.

Status 2026-12-12: ingen plugin fra andre er tatt inn, og veiledningen er ikke publisert på app.tuli.no/docs. Først
lager én eller to inviterte utviklere hver sin plugin, og senere blir det åpent for alle. Trinnene står i
`docs/plugins.md` («Det Ryan har bestemt»).

## Slik virker det

En plugin er en mappe, `src/plugins/<id>/`, i plattformen. Den bygges sammen med resten, og bedriften slår den på selv
under Funksjoner. Da lages tabellene dens i bedriftens egen database, og sidene åpnes. Slås den av, stenges sidene, og
dataene blir liggende.

Pluginen bruker bare `@tuli/plugin-sdk`, aldri filene i kjernen eller i andre plugins. En test stopper den ellers.
**Testen er ikke en sperre.** Pluginen kjører i samme server som resten, og ren SQL når hele bedriftens database. Derfor
leser noen hos Tuli all koden før en plugin tas inn, og ved hver endring.

## Filene

| Fil | Hva den gjør | Må den være der? |
| --- | --- | --- |
| `plugin.ts` | Manifestet: navn, tilganger, adresser | Ja |
| `admin.ts` | Menypunktet, kortet på Funksjoner og «Slik fungerer det» | Ja |
| `drizzle/schema.ts` | Egne tabeller | Når den lagrer noe |
| `pages/admin/…`, `pages/site/…` | Sidene i admin og på nettsiden | Når den har sider |
| `site.ts` og `blocks.tsx` | Seksjonen på forsiden og lenkene i menyen | Når den vises på nettsiden |
| `server.ts` | Oversikt, «Kom i gang», varslene i admin og søket | Nei |
| `jobs.ts` | Det som kjører til faste tider | Nei |
| `payments.ts` | Det som skjer når en kunde har betalt | Med tilgangen `betaling` |
| `tools.ts` | Verktøy for AI-assistenter | Med tilgangen `ai` |

## 1. Manifestet

```ts
import { definePlugin } from "@tuli/plugin-sdk";

export default definePlugin({
  id: "gjestebok",
  label: "Gjestebok",
  description: "Hilsener fra besøkende, som vises på nettsiden når bedriften har godkjent dem.",
  sdk: 1,
  publisher: "Firmaet ditt AS",
  access: ["data"],
  selfServe: 90,
  area: "kunder",
  routes: ["/gjestebok", "/admin/gjestebok"],
  migrations: true,
});
```

- `id` lagres hos bedriftene og endres aldri. Bare bokstaver, med liten først.
- `publisher` og `access` vises til eieren på Funksjoner, over bryteren.
- `area` er området i admin. En ansatt uten det området ser ikke pluginen.
- `routes` er alle adressene pluginen eier. De er stengt når den er av.
- `privacy` må være med når pluginen lagrer noe om en person. Teksten blir et punkt i personvernerklæringen på
  nettsiden til bedriften.

Alle feltene er forklart i `src/plugins/define.ts`.

## 2. Tilgangene

Be bare om det pluginen bruker. Manifestet og koden må stemme, ellers feiler testen.

| Tilgang | Del av SDK-en | Det eieren ser |
| --- | --- | --- |
| `data` | `db` | Lagrer og leser data i databasen deres |
| `kunder` | `customers` | Ser navn og e-post til kunden som er logget inn |
| `epost` | `email` | Sender e-post fra bedriften |
| `varsler` | `push` | Sender varsler til telefonene deres |
| `betaling` | `payments` | Tar betalt av kundene på nett, til kontoen deres |
| `ai` | `tools` | Gir verktøy til AI-assistenter dere lager en nøkkel til |
| `nett` | `http` | Henter fra og sender til andre tjenester på nettet |

Disse delene krever ingen tilgang:

- `@tuli/plugin-sdk`: manifestet, kroner og norsk tid
- `@tuli/plugin-sdk/admin`: menyen og kortet på Funksjoner
- `@tuli/plugin-sdk/site`: seksjoner og lenker på nettsiden
- `@tuli/plugin-sdk/blocks`: hvordan seksjonene tegnes
- `@tuli/plugin-sdk/server`: bedriften, roller, innstillinger og jobber
- `@tuli/plugin-sdk/ui`: knapper, lister og skjemaer som i resten av admin

Av npm-pakker kan den bruke `react`, `next/navigation`, `next/link`, `next/image`, `lucide-react`, `drizzle-orm`,
`drizzle-orm/pg-core`, `zod` og `server-only`.

Den kan ikke bruke `fetch` (bruk `outsideFetch` med tilgangen `nett`), `process`, `eval` eller
`dangerouslySetInnerHTML`. Den får aldri nøklene til bedriften, og det finnes ingen tilgang til kassen, journalen eller
andre bedrifter.

Sjekken (`src/plugins/sdk-check.ts`) leser alle filene i mappen, også JavaScript og testene. I tillegg stopper den:

- `constructor`, `prototype`, `Reflect`, `Proxy`, `WebAssembly`, `self` og `import.meta`
- oppslag med et navn som lages mens koden kjører (`x[navn]`). Faste tekster og tall går (`x["a"]`, `liste[0]`); ellers
  bruk `Map`, `.at()` eller `.find()`
- `setTimeout` og `setInterval` med noe annet enn en funksjon

Med tilgangen `data` bruker den bare sine egne tabeller, gjennom spørringene i `drizzle-orm`. Den kan ikke bruke ren SQL
(`sql`), `pgSchema` eller tabeller med andre navn, og `db()` stopper spørringer mot andre tabeller også mens den kjører.

## 3. Reglene for koden

- **Sider i admin** starter med `requireAdminPage()`.
- **En server action er en åpen adresse.** I admin starter den med `requireAdmin("/admin/…")`. På nettsiden starter den
  med `pluginIsOn("<id>")` og `customerGate()`, og sjekker alt den får inn.
- **Skjemaer som er åpne for alle** må ha en grense, så ingen kan fylle databasen. Se `MAKS_VENTER` i eksempelet.
- **Tabellene** begynner med id-en (`gjestebok_…`, og `minPlugin` gir `min_plugin_…`). Endre aldri en migrering som er
  tatt i bruk; lag en ny.
- **Varsler** vises på en låst telefon: aldri navn, beskjeder eller hva noen har kjøpt.
- **`paid` i `payments.ts`** kan komme flere ganger for samme betaling, så den må tåle det.
- **AI-verktøy** gir ikke videre tekst fra ukjente, for den kan lure assistenten til å gjøre noe.
- **Nøkler** skal ikke i koden eller i `pluginSettings`, som lagrer verdiene som de er.
- **Teksten** er på norsk bokmål og sier bare det pluginen faktisk gjør.

## 4. Legg den inn i plattformen

Prøv gjerne med eksempelet først: `cp -R examples/gjestebok src/plugins/`.

1. Legg pluginen sist i listen i samlefilene den har en fil for: alltid `registry.ts` og `admin.ts`, og `site.ts`,
   `blocks.ts`, `server.ts`, `jobs.ts`, `payments.ts` og `tools.ts` når den har dem. Alle ligger i `src/plugins/`.
2. Lag én fil per side i `src/app`, fordi Next.js trenger den der. Sidene i admin:

   ```ts
   // src/app/admin/(beskyttet)/gjestebok/page.tsx
   export { default, metadata } from "@/plugins/gjestebok/pages/admin/page";
   export const dynamic = "force-dynamic";
   ```

   Sidene på nettsiden:

   ```ts
   // src/app/sites/[tenant]/(shop)/gjestebok/page.tsx
   import Page from "@/plugins/gjestebok/pages/site/page";
   import { visitorPage } from "@/lib/tenant/visitors";

   export { metadata } from "@/plugins/gjestebok/pages/site/page";
   export default visitorPage(Page);
   export const revalidate = 300;
   ```

   `visitorPage` gjør at innholdet ikke sendes til besøkende før nettsiden er publisert. Har siden `generateMetadata`,
   går den gjennom `visitorMetadata`. `src/lib/tenant/visitors.test.ts` stopper en side som mangler det.

3. Har den tabeller, lages SQL-en etter hver endring i `drizzle/schema.ts`:

   ```bash
   PLUGIN=gjestebok npm run db:plugin
   ```

4. Har den jobber, må hver av dem også stå i `vercel.json`, med samme tid.

## 5. Prøv den lokalt

Slå den på hos en lokal testbedrift (`npm run sim`, `docs/simulering/`). Da lages tabellene også:

```bash
npm run tenant -- modules sim-frisor +gjestebok
```

Gå så gjennom dette i nettleseren:

- Kortet på Funksjoner, med «Laget av» og tilgangene
- Menypunktet og siden i admin, også uten data
- Siden på nettsiden og seksjonen på forsiden
- Personvernerklæringen
- At sidene er stengt når den er av (det kan ta opptil et minutt)
- Mobil

## 6. Testene

```bash
npx tsc --noEmit
```

```bash
npm run lint
```

```bash
npm test
```

`sdk.test.ts` sier hva som er feil når pluginen går utenfor SDK-en. Noen tester passer på at menyen, nettsiden og
listene er som før, og de feiler alltid når en plugin legges til:

1. Lag fasitene på nytt:

   ```bash
   SKRIV_FASIT=1 npx vitest run src/plugins
   ```

2. Legg pluginen til i listene i `registry.test.ts` og, hvis den har varsler, `varsler.test.ts`.
3. Kjør testene på nytt, og les endringene i fasitene. Bare nye linjer, tilfellene som heter «alle …» og de samlede
   listene (for eksempel «blokker») skal være endret. Er «ingen», «bare booking» eller en bransje endret, merker
   bedrifter uten pluginen den, og da er noe feil.

## 7. Gjennomgangen hos Tuli

Før en plugin fra andre tas inn, leser noen hos Tuli all koden og svarer ja på alt dette:

- [ ] Gjør den bare det beskrivelsen og tilgangene sier?
- [ ] Går sjekken gjennom uten unntak (ingen ren SQL, ingen tabeller med andre navn)?
- [ ] Er alle server actions sjekket, både rollen og det som kommer inn?
- [ ] Er det klart hvilke andre tjenester den snakker med, og hva den sender dit?
- [ ] Har den `privacy` hvis den lagrer noe om en person, og kan bedriften slette det?
- [ ] Er migreringene bare nye tabeller med pluginens eget navn? Sjekken stopper alt annet i `drizzle/*.sql`.
- [ ] Er `openRoutes` bare dens egne adresser? Sjekken stopper `/admin` og andres.
- [ ] Er den prøvd på `tulitest`?
- [ ] Har Ryan sagt ja?
