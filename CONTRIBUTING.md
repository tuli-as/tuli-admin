# Bidra

Koden er ikke offentlig ennå. I dag er det bare Tuli som jobber her. Lisensen står i [README.md](README.md#lisens).

Før en endring fra deg kan tas inn, godtar du bidragsavtalen, en Harmony-avtale. Du beholder opphavsretten, og Tuli kan
bruke bidraget under alle lisenser. Hva den sier, og hvordan du godtar den, står i [CLA.md](CLA.md).

## Kom i gang

- [README.md](README.md) forklarer hvordan koden henger sammen.
- [docs/installasjon.md](docs/installasjon.md) går fra en tom maskin til en bedrift som virker.
- [docs/lag-en-plugin.md](docs/lag-en-plugin.md) og `examples/gjestebok/` viser hvordan en plugin lages. En plugin bruker
  bare `@tuli/plugin-sdk`, aldri filene i kjernen eller i andre plugins.

## Slik sender du en endring

- Godta [bidragsavtalen](CLA.md) første gang. Roboten på pull requesten viser deg hvordan.
- Én ting per pull request, med noen ord om hva den gjør og hvorfor.
- Kjør `npm test`, `npx tsc --noEmit` og `npm run lint` før du sender den.
- Noen hos Tuli leser all koden før den tas inn, også ved hver endring i en plugin. Pluginen kjører i samme server som
  resten og når hele bedriftens database, så testene alene er ikke nok.
- Endringen legges inn i Tulis eget repo og kommer med hit i neste kopi.

## Regler i koden

- **Ingen nøkler** i koden, i commits eller i testene. `.env.local.example` viser hvilke som finnes.
- **Ingen ekte bedrifter eller personer.** Bruk oppdiktede navn, som Linde Hudklinikk, i kode, kommentarer og tester.
- **Ingenting for én bedrift i koden.** Det én bedrift trenger, blir en innstilling eller en del av en plugin, så alle kan
  bruke det.
- **`src/closed` er tomt her.** Det er det Tuli har i tillegg, og den åpne koden skal virke uten det.
- **Kassen og journalen er ikke med.** De er lovregulerte, og Tuli svarer for dem.

## Sikkerhetsfeil

Si fra til Tuli direkte, ikke i en issue eller en pull request, så feilen kan rettes før andre ser den. Hvordan står i
[SECURITY.md](SECURITY.md).
