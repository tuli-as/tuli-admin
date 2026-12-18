# Plattformen

Nettside, nettbutikk, timebestilling, kurs, gavekort, kundeklubb og admin for mange bedrifter fra én kodebase. Hver bedrift
har sitt eget domene, sin egen database og sine egne nøkler.

Next.js (App Router), React, TypeScript, Tailwind CSS, Postgres med Drizzle, Better Auth, Stripe, Vipps og Resend.

## Kom i gang

[docs/installasjon.md](docs/installasjon.md) går fra en tom maskin til en bedrift som virker.

| Kommando | Hva den gjør |
| --- | --- |
| `npm run dev` | Starter utviklingsserveren |
| `npm run build` | Bygger for produksjon |
| `npm test` | Kjører testene |
| `npm run lint` | Kjører ESLint |
| `npm run tenant -- list` | Viser bedriftene i registeret |

## Slik henger det sammen

- **Bedriftene** står i registeret (`src/db/platform-schema.ts`). `src/proxy.ts` finner bedriften fra domenet.
- **Nettsidene** bruker én felles mal (`src/app/sites/[tenant]`), som eieren endrer i byggeren i admin.
- **Admin** ligger i `src/app/admin`.
- **Funksjonene** er plugins i `src/plugins/<id>`, som hver bedrift slår av og på. Lag din egen:
  [docs/lag-en-plugin.md](docs/lag-en-plugin.md).
- **`src/closed`** er det Tuli har i tillegg, og er tomt her. `src/closed/platform.ts` leser hvem som drifter plattformen.

## Lisens

- **Kjernen og de åpne pluginene:** [AGPL-3.0](LICENSE), bare versjon 3 (`AGPL-3.0-only`). Den som tilbyr en endret utgave som nettjeneste, må dele
  endringene sine.
- **`src/plugin-sdk/` og `examples/`:** [MIT](src/plugin-sdk/LICENSE), så det er enkelt å lage plugins.
- **Bildene av bransjene, skriftene og pakkene** har sine egne lisenser: [THIRD-PARTY.md](THIRD-PARTY.md).

Lisensen gir ikke rett til å bruke navnet Tuli eller blomsten i `public/tuli/`, for eksempel på en tjeneste du drifter
selv.

Bidrag tas inn under bidragsavtalen i [CLA.md](CLA.md).

Sikkerhetsfeil sier du fra om som i [SECURITY.md](SECURITY.md).
