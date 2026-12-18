# Sett opp plattformen selv

Fra en tom maskin til en bedrift som virker, med nettside, admin og innlogging. Del 1 tar rundt ti minutter og trenger
ingen kontoer hos andre. Del 2 er det du trenger for å legge den på nett.

## 1. På din egen maskin

Du trenger [Node.js](https://nodejs.org) 24 og [Postgres](https://www.postgresql.org/download/) 16 eller nyere, som
kjører på maskinen.

**Pakkene og databasen**

```bash
npm ci
createdb plattform_dev
cp .env.local.example .env.local
```

**Innstillingene.** Åpne `.env.local`, og fyll inn dette:

| Navn | Hva du skriver |
| --- | --- |
| `PLATFORM_DATABASE_URL` | `postgres://<bruker>@localhost:5432/plattform_dev`. Brukeren er den du kjørte `createdb` med |
| `PLATFORM_SECRET_KEY` | Det `openssl rand -base64 32` skriver ut. Den krypterer nøklene til bedriftene, så ta vare på den |
| `SIM_PASSWORD` | Et passord på minst 10 tegn, til den tenkte bedriften under |

**Registeret.** Det er databasen som holder oversikt over bedriftene. Hver bedrift får i tillegg sin egen database.

```bash
npx drizzle-kit migrate --config drizzle.platform.config.ts
```

**En tenkt bedrift med innhold.** Den får oppdiktede produkter, behandlinger og en artikkel, og nettsiden publiseres.

```bash
npm run sim -- new hudklinikk
npm run sim -- fill sim-hudklinikk
npm run dev
```

- Nettsiden: `http://sim-hudklinikk.localhost:3000`
- Admin: `http://sim-hudklinikk.localhost:3000/admin`. E-postadressen til eieren skrives ut når bedriften lages, og
  passordet er `SIM_PASSWORD`.

**Din egen bedrift.** Kommandoen spør etter et passord til eieren. Organisasjonsnummeret er ni siffer.

```bash
npm run tenant -- provision min-bedrift "Min Bedrift AS" 999999999 eier@example.com "Kari Nordmann" butikk
```

Logg inn på `http://min-bedrift.localhost:3000/admin`. «Kom i gang» på Oversikt viser hva som gjenstår før nettsiden kan
publiseres. Bransjene du kan velge, skrives ut hvis du skriver en som ikke finnes.

**E-post.** Uten en nøkkel sendes ingenting, og koder for innlogging skrives i terminalen der `npm run dev` kjører. Med
`PLATFORM_RESEND_API_KEY` går all e-post fra maskinen din bare til `PLATFORM_CONTACT_EMAIL`, aldri til en kunde.

**Rydde opp:** `npm run sim -- reset --all` sletter de tenkte bedriftene, og `npm run tenant -- deprovision min-bedrift`
sletter din egen.

## 2. På nett

**Denne delen er ikke prøvd fra bunnen av.** Den beskriver det koden trenger. Tuli kjører selv på Vercel og Neon, og
andre steder er ikke støttet: en database på en annen maskin må være hos Neon.

1. **Domenet.** Hver bedrift får adressen `<bedrift>.<domenet ditt>`, og plattformen selv bruker `app.<domenet ditt>`.
   Pek `*.<domenet ditt>` til prosjektet på Vercel.
2. **Registeret:** en egen database hos Neon. Legg adressen i `PLATFORM_DATABASE_URL`, og kjør migreringen fra del 1.
3. **Miljøvariablene** i prosjektet på Vercel, og i filen `.env.platform.local` på maskinen din (aldri i git):

| Navn | Må den være der? | Hva den er |
| --- | --- | --- |
| `PLATFORM_DATABASE_URL`, `PLATFORM_SECRET_KEY` | Ja | Registeret og krypteringsnøkkelen |
| `PLATFORM_DOMAIN` | Ja | Domenet ditt, for eksempel `min-plattform.no` |
| `NEON_API_KEY` | Ja | Lager databasen til hver ny bedrift |
| `CRON_SECRET` | Ja | Lar Vercel kjøre de faste jobbene i `vercel.json` |
| `PLATFORM_NAME`, `PLATFORM_OPERATOR` | Når du drifter for andre | Navnet, og firmaet som er databehandler. Firmaet står i personvernerklæringen til bedriftene |
| `PLATFORM_CONTACT_EMAIL` | Anbefalt | Dit bedriftene skriver når de trenger hjelp. Ellers `post@<domenet ditt>` |
| `PLATFORM_RESEND_API_KEY`, `PLATFORM_EMAIL_FROM_ADDRESS` | For e-post | Nøkkelen hos Resend, og en adresse på et domene som er bekreftet der |
| `PLATFORM_BLOB_READ_WRITE_TOKEN` | For bilder | Lagringen hos Vercel Blob |
| `BLOB_IMAGE_HOSTS` | Anbefalt | Blob-lagrene bildene kan vises fra, med komma mellom (`<id>.public.blob.vercel-storage.com`). Uten den godtar bildeoptimaliseringen alle lagre hos Vercel. Leses ved bygg |
| `PLATFORM_ADMIN_EMAILS` | Nei | De som skal komme inn i admin hos alle bedriftene, med komma mellom |
| `PLATFORM_GOOGLE_CLIENT_ID`, `PLATFORM_GOOGLE_CLIENT_SECRET`, `PLATFORM_AUTH_SECRET` | For Google | Se under |

4. **Den første bedriften:** `npm run tenant:prod -- provision …`, som i del 1.

**«Fortsett med Google»** vises på innloggingen bare når de tre nøklene er satt. Lag en OAuth-klient i Google Cloud, og
legg inn `https://app.<domenet ditt>/api/auth/callback/google` som godkjent adresse (og
`http://localhost:3000/api/auth/callback/google` for maskinen din). `PLATFORM_AUTH_SECRET` er det `openssl rand -base64 32`
skriver ut. Alle bedriftene bruker den samme klienten.

## Når skjemaet endres

Den nye versjonen kan ha nye migreringer. Kjør dem før du bytter til den nye koden:

```bash
npx drizzle-kit migrate --config drizzle.platform.config.ts
npm run migrate
```

Den andre går gjennom databasene til alle aktive bedrifter. Den kan trygt kjøres flere ganger.

## Hva som ikke er med

- **Kassen og journalen.** De er lovregulerte, og finnes bare hos Tuli.
- **Registreringen, abonnementene, driftspanelet og mobilappen**, som hører til tjenesten til Tuli. Her lages bedriftene
  med kommandoen over, og ingen betaler for plattformen.
- **Tekstene bedriftene er ansvarlige for:** les gjennom personvernerklæringen og salgsbetingelsene før en nettside
  publiseres. De er skrevet for slik Tuli drifter plattformen.
