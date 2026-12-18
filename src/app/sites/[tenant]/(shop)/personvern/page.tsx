import { Fragment } from "react";
import type { Metadata } from "next";
import { getOwnText } from "@/plugins/pages/api/pages";
import OwnTextPage from "@/plugins/pages/shared/OwnTextPage";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";
import { PLUGIN_PRIVACY_TEXTS } from "@/plugins/privacy";
import { PLUGIN_PRIVACY } from "@/plugins/registry";
import { PLATFORM } from "@/closed/platform";
import { APP_HOST } from "@/lib/tenant/hosts";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

async function pageMetadata(): Promise<Metadata> {
  const { COMPANY_NAME } = await siteConstants();
  return {
    title: (await getOwnText("personvern"))?.title ?? "Personvernerklæring",
    description: `Personvernerklæring for ${COMPANY_NAME}. Les om hvordan vi behandler dine personopplysninger.`,
    alternates: { canonical: "/personvern" },
  };
}

async function PrivacyPage() {
  const [{ EMAIL, SITE_HOST, COMPANY_NAME, ORG_NUMBER, ADDRESS, CLUB_NAME }, { modules, settings }] = await Promise.all([siteConstants(), getTenant()]);
  const booking = Boolean(modules.booking);
  const newsletter = Boolean(modules.newsletter);
  const own = await getOwnText("personvern");
  if (own) return <OwnTextPage page={own} />;
  // What the functions that are on say for themselves, under each heading (src/plugins/privacy.ts)
  const texts = PLUGIN_PRIVACY_TEXTS.filter((p) => modules[p.id]);
  // The platform runs the login, and Google goes through Tuli-konto on app.tuli.no (settings.auth «tuli»,
  // docs/egen-innlogging.md): the customers are told before a business is switched (Ryan 2026-11-29)
  const tuliLogin = settings.auth === "tuli";
  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <div className="mx-auto max-w-3xl">
        {/* &shy;: where a phone may split the word, as in OwnTextPage */}
        <h1 className="break-words font-serif text-4xl font-normal tracking-tight text-balance md:text-6xl">Personvern&shy;erklæring</h1>
        <p className="mt-4 text-muted-foreground">
          Sist oppdatert: {texts.length > 0 || tuliLogin ? "November 2026" : "Februar 2026"}
        </p>

        <div className="article-body mt-8">
        <h2>1. Behandlingsansvarlig</h2>
        <p>
          {COMPANY_NAME}
          {ORG_NUMBER && ` (org.nr: ${ORG_NUMBER})`}
          {ADDRESS && `, ${ADDRESS}`}, er behandlingsansvarlig for personopplysninger som samles
          inn via {SITE_HOST}.
        </p>

        <h2>2. Hvilke opplysninger samler vi inn?</h2>
        <p>Vi samler inn følgende personopplysninger:</p>
        <ul>
          <li>
            <strong>Kontaktinformasjon:</strong> Navn, e-post, telefonnummer og
            adresse ved kjøp.
          </li>
          <li>
            <strong>Betalingsinformasjon:</strong> Behandles sikkert via Stripe eller Vipps MobilePay
            og lagres ikke hos oss.
          </li>
          <li>
            <strong>Ordrehistorikk:</strong> Informasjon om dine bestillinger.
          </li>
          <li>
            <strong>Kontoopplysninger:</strong> Dersom du oppretter en konto hos
            oss.{tuliLogin && " Logger du inn med Google, får vi navnet, e-postadressen og Google-ID-en din fra Google."}
          </li>
          {newsletter && (
            <li>
              <strong>Nyhetsbrev:</strong> Melder du deg på nyhetsbrevet på nettsiden, sender vi en lenke til
              e-postadressen. Adressen kommer på listen først når du har bekreftet med lenken. Til da lagrer vi den ikke,
              bare en kode laget av den, så samme adresse ikke får mer enn én slik e-post om dagen.
            </li>
          )}
          {booking && (
            <li>
              <strong>Timebestilling:</strong> Behandlingen du bestiller, tidspunktet, behandleren, mobilnummeret
              ditt og beskjeden du eventuelt skriver til oss. Helseopplysninger skal ikke skrives i beskjedfeltet.
            </li>
          )}
          {texts.map((p) => (
            <li key={p.id}>
              <strong>{p.collected.title}:</strong> {p.collected.text}
            </li>
          ))}
          {PLUGIN_PRIVACY.filter((p) => modules[p.id]).map((p) => (
            <li key={p.id}>
              <strong>{p.label}:</strong> {p.text}
            </li>
          ))}
          <li>
            <strong>Mobilnummer for SMS:</strong> Bare hvis du som medlem har sagt ja til
            tilbud på SMS.
          </li>
        </ul>

        <h2>3. Formål med behandlingen</h2>
        <p>Vi bruker personopplysningene dine til å:</p>
        <ul>
          <li>Behandle og levere bestillinger</li>
          {booking && <li>Bestille, flytte og avbestille timer, og sende bekreftelse og påminnelse om timen</li>}
          {texts.map((p) => (
            <li key={p.id}>{p.purpose}</li>
          ))}
          <li>Kommunisere med deg om ordrer og kundeservice</li>
          <li>
            Gi deg medlemsfordeler og sende tilbud og nyheter på e-post, hvis du er
            medlem i {CLUB_NAME}, og på SMS hvis du i tillegg har sagt ja til det
          </li>
          {newsletter && <li>Sende nyhetsbrev på e-post, hvis du har meldt deg på og bekreftet det</li>}
          <li>Forbedre våre tjenester og nettside</li>
        </ul>

        <h2>4. Rettslig grunnlag</h2>
        <p>
          Behandling av personopplysninger skjer på grunnlag av avtale (ved
          kjøp), samtykke (medlemskap i kundeklubben{newsletter && " og påmelding til nyhetsbrevet"}) og berettiget interesse (forbedring av
          tjenester).
        </p>
        {texts.map((p) => (
          <p key={p.id}>{p.legal}</p>
        ))}

        {texts.map((p) => (
          <Fragment key={p.id}>
            <h2>{p.section.title}</h2>
            <ul>
              {p.section.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </Fragment>
        ))}

        <h2>5. Deling av opplysninger</h2>
        <p>
          Vi deler personopplysninger med følgende tredjeparter for å kunne
          levere våre tjenester:
        </p>
        <ul>
          <li>Stripe (betalingsbehandling)</li>
          <li>Vipps MobilePay (betaling med Vipps; med ditt samtykke deler Vipps navn, adresse, telefon og e-post med oss)</li>
          <li>{tuliLogin ? "Neon (database, lagret i EU)" : "Neon (database og innlogging, lagret i EU)"}</li>
          {tuliLogin && PLATFORM.operator && (
            <li>
              {PLATFORM.operator} (leverer nettsiden og innloggingen som vår databehandler. Logger du inn med Google, går innloggingen
              via {APP_HOST}, og {PLATFORM.name} får navnet, e-postadressen og Google-ID-en din bare for å logge deg inn hos oss)
            </li>
          )}
          <li>Vercel (drift av nettsiden og lagring av bilder)</li>
          <li>Posten/Bring og Profrakt (levering av pakker)</li>
          <li>Resend (utsending av ordrebekreftelser og nyhetsbrev på e-post)</li>
          {texts.map((p) => (
            <li key={p.id}>{p.sharing}</li>
          ))}
          <li>Google (statistikk med Google Analytics, bare med ditt samtykke)</li>
        </ul>

        <h2>6. Dine rettigheter</h2>
        <p>Du har rett til å:</p>
        <ul>
          <li>Få innsyn i personopplysningene vi har om deg</li>
          <li>Kreve retting eller sletting av dine opplysninger</li>
          {texts.map((p) => (
            <li key={p.id}>{p.rights}</li>
          ))}
          <li>
            Melde deg ut av kundeklubben når som helst, under Min konto eller med
            lenken nederst i hvert nyhetsbrev, og dermed trekke tilbake samtykket til
            e-post og SMS. SMS kan du også slå av alene under Min konto.
          </li>
          <li>Klage til Datatilsynet</li>
        </ul>

        <h2>7. Informasjonskapsler (cookies)</h2>
        <p>
          Nettsiden bruker noen nødvendige informasjonskapsler og lokal lagring for at den
          skal virke, for eksempel for handlekurven og innloggingen. Disse krever ikke samtykke.
        </p>
        <p>
          Bare hvis du godtar det, bruker vi Google Analytics til statistikk over hvordan
          nettsiden brukes, for eksempel hvilke sider som besøkes og hvilke produkter som
          kjøpes. Google Analytics setter da egne informasjonskapsler (som starter med
          «_ga»). Vi bruker ikke informasjonskapsler til annonser. Du kan når som helst endre
          valget med lenken «Endre samtykke til informasjonskapsler» nederst på siden.
        </p>
        <p>
          Uansett hva du velger, teller nettsiden hvor mange ganger hvert produkt blir vist og
          lagt i handlekurven, slik at vi ser hvilke produkter kundene er interessert i. Dette
          skjer uten informasjonskapsler, og vi lagrer ikke IP-adressen din eller noe annet som
          kan knyttes til deg – bare antallet per produkt per dag.
        </p>

        <h2>8. Kontakt</h2>
        <p>
          Har du spørsmål om vår behandling av personopplysninger, kontakt oss
          på{" "}
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
        </p>
        </div>
      </div>
    </div>
  );
}

export default visitorPage(PrivacyPage);
export const generateMetadata = visitorMetadata(pageMetadata);
