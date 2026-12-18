import { goLiveHref, HAS_SUBSCRIPTION } from "@/lib/live/rules";
import type { SELF_SERVE_MODULES } from "@/lib/tenant/industry";
import { pluginGuide } from "@/plugins/admin";

// «Slik fungerer det» on Oversikt (Ryan 2026-11-28): for each function, what a business that is new here
// does to get it working, what the customers see, and what is good to know. Written for someone who has
// never used Tuli, and only what the platform does today: the pages linked are the ones in the admin, the
// e-mails the ones in src/lib/email/templates.ts.

type SelfServe = (typeof SELF_SERVE_MODULES)[number];

export interface GuideStep {
  text: string;
  /** The page where it is done */
  href?: string;
}

export interface Guide {
  /** «Slik kommer dere i gang», in order */
  steps: GuideStep[];
  /** «Slik ser kundene det» */
  customers: string;
  /** «Godt å vite» */
  tips?: string[];
}

const PAYMENT: GuideStep = { text: "Sett opp betaling med kort, så kundene kan betale på nett.", href: "/admin/betaling" };
// Before going live visitors see «Kommer snart»; only the team sees the preview (src/lib/live/gate.ts)
const LIVE: GuideStep = { text: `${HAS_SUBSCRIPTION ? "Gå live" : "Publiser nettsiden"} når dere er klare. Til da ser besøkende «Kommer snart», og bare dere ser forhåndsvisningen.`, href: goLiveHref() };

/** The guide for a function; `services` is the industry's word for what is on the price list («Tjenester») */
export function guideFor(id: SelfServe, services = "Behandlinger"): Guide {
  const lower = services.toLowerCase();
  switch (id) {
    case "pages":
      return {
        steps: [
          { text: "Slå på Mine sider." },
          { text: "Åpne Mine sider og velg en mal, for eksempel Om oss, priser, spørsmål og svar eller ansatte.", href: "/admin/sider" },
          { text: "Skriv tittel og tekst, og lagre." },
        ],
        customers: "Sidene dere lager, kommer i menyen på nettsiden, så kundene finner dem.",
        tips: ["Forsiden, Om oss og kontakt har dere alltid. Mine sider er for alt det andre dere vil fortelle."],
      };
    case "blog":
      return {
        steps: [
          { text: "Slå på Blogg." },
          { text: "Åpne Blogg og lag en ny artikkel.", href: "/admin/blogg" },
          { text: "Skriv tittel, ingress og tekst. Bruk gjerne mellomtitler, lister og lenker." },
          { text: "Fyll inn beskrivelsen i Google, og publiser." },
        ],
        customers: "Bloggen får sin egen side på nettsiden, og de nyeste artiklene vises på forsiden.",
        tips: ["Beskrivelsen i Google er det folk ser i søkeresultatet. En god setning der gir flere klikk."],
      };
    case "shop":
      return {
        steps: [
          { text: "Slå på Nettbutikk og frakt." },
          { text: "Legg inn varene med bilde, pris og hvor mange dere har på lager.", href: "/admin/produkter" },
          { text: "Sett hva frakten koster, og om kundene kan hente selv.", href: "/admin/frakt" },
          PAYMENT,
          LIVE,
        ],
        customers: "Kundene ser Nettbutikk i menyen og varene på forsiden. De legger varer i handlekurven, betaler med kort og får bekreftelse på e-post.",
        tips: [
          "Nye bestillinger kommer under Salg → Ordrer, og dere får et varsel. Kunden får e-post når ordren er sendt eller klar til henting.",
          "En vare kan skjules uten å slettes, for eksempel når den er utsolgt for en periode.",
        ],
      };
    case "giftCards":
      return {
        steps: [
          { text: "Slå på Gavekort." },
          PAYMENT,
          LIVE,
          { text: "Selger dere gavekort i lokalet også, legger dere dem inn under Gavekort, så de kan brukes på nett.", href: "/admin/gavekort" },
        ],
        customers: "Kundene kjøper gavekort på nettsiden og får det på e-post med en kode. Koden kan brukes hos dere og i nettbutikken.",
        tips: ["Under Gavekort ser dere saldoen og historikken på hvert kort, og hvor mye som er til gode hos kundene."],
      };
    case "discountCodes":
      return {
        steps: [
          { text: "Slå på nettbutikken først. Rabattkodene brukes i handlekurven." },
          { text: "Lag en kode: velg type rabatt og når den gjelder. Sett gjerne et minstebeløp eller hvor mange ganger den kan brukes.", href: "/admin/rabattkoder" },
          { text: "Del koden med kundene, for eksempel i et nyhetsbrev eller på sosiale medier." },
        ],
        customers: "Kundene skriver koden i handlekurven og ser rabatten før de betaler.",
      };
    case "booking":
      return {
        steps: [
          { text: `Slå på Booking. ${services} slås på samtidig.` },
          { text: `Åpne oppsettet: legg inn hvem kundene kan bestille hos, og hvilke ${lower} dere har, med tid og pris.`, href: "/admin/booking/oppsett" },
          { text: "Legg inn stengte dager, og velg reglene, for eksempel om kundene betaler når de bestiller." },
          { text: "Skal kundene betale på nett, setter dere opp betaling med kort.", href: "/admin/betaling" },
          LIVE,
        ],
        customers: "Kundene trykker «Bestill time» på nettsiden, velger hva og hos hvem, og en ledig tid. De får bekreftelse på e-post, og en påminnelse før timen.",
        tips: [
          "Timene ser dere i kalenderen under Booking og på Hjem. Dere kan også legge inn timer selv, for eksempel når noen ringer.",
          "Dere får et varsel for hver nye time.",
        ],
      };
    case "courses":
      return {
        steps: [
          { text: "Slå på Kurs og arrangementer." },
          { text: "Lag et kurs: velg om det er én kveld, en kursrekke eller faste timer hver uke. Sett pris, antall plasser og fristen for å melde seg av.", href: "/admin/kurs/ny" },
          { text: "Legg inn gangene, og publiser kurset." },
          { text: "Koster kurset noe, setter dere opp betaling med kort. Gratis arrangementer trenger ikke det.", href: "/admin/betaling" },
          LIVE,
        ],
        customers: "Kundene ser Kurs i menyen, melder seg på og betaler. Er det fullt, kan de sette seg på venteliste og får e-post når en plass blir ledig.",
        tips: ["Melder noen seg av før fristen, får de pengene tilbake automatisk, og plassen går til den første på ventelisten."],
      };
    case "treatments":
      return {
        steps: [
          { text: `${services} følger med booking, og er på så lenge booking er på.` },
          { text: `Legg inn ${lower} med beskrivelse, tid og pris, og sorter dem i kategorier.`, href: "/admin/behandlinger" },
        ],
        customers: `${services} vises i menyen og på forsiden med priser, og kundene kan bestille time til dem.`,
      };
    case "club":
      return {
        steps: [
          { text: "Slå på Kundeklubb." },
          { text: "Sett reglene for bonus: hvor mye kundene tjener per 1000 kr, når bonusen kan brukes, og når den går ut.", href: "/admin/bonus" },
        ],
        customers: "Kundene blir medlem på nettsiden og tjener bonus når de handler. Bonusen kan brukes på neste kjøp.",
        tips: ["Under Bonus ser dere hvordan reglene står for kundene, og dere kan gi eller trekke bonus for en kunde."],
      };
    case "campaigns":
      return {
        steps: [
          { text: "Slå på Kampanjer." },
          { text: "Lag en kampanje: velg hva den gjelder, kampanjeprisen og gjerne et merke på kortet. Sett datoer hvis den skal gå av seg selv.", href: "/admin/kampanjer" },
        ],
        customers: `Kampanjene vises på forsiden, med kampanjeprisen ved siden av den vanlige. Tilbud på ${lower} får sin egen side.`,
      };
    case "newsletter":
      return {
        steps: [
          { text: "Slå på Nyhetsbrev." },
          { text: "Skriv et nyhetsbrev: emnelinje, tekst og gjerne en knapp med lenke.", href: "/admin/nyhetsbrev/ny" },
          { text: "Se på forhåndsvisningen, og send." },
        ],
        customers: "Nyhetsbrevet går til kundene som har sagt ja til det. Alle får en lenke for å melde seg av.",
        tips: [
          "Før dere har gått live, går e-post bare til dere selv. Det er fint for å teste.",
          "Store lister sendes i puljer, litt hver dag.",
        ],
      };
    case "vatReport":
      return {
        steps: [
          { text: "Slå på MVA-rapport." },
          { text: "Åpne rapporten og velg perioden.", href: "/admin/rapport" },
          { text: "Se salget fordelt på mva-sats og betalingsmåte, og last det ned til regnskapet." },
        ],
        customers: "Bare for dere. Kundene ser ingenting av den.",
        tips: ["Tallene til mva-meldingen står samlet i rapporten."],
      };
    // A plugin made with the SDK has its own (`guide` in src/plugins/<id>/admin.ts)
    default:
      return pluginGuide(id) ?? { steps: [], customers: "" };
  }
}
