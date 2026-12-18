// The texts on the shared site that differ per business (src/lib/tenant/copy.ts). Pure, so the
// types and the admin can use the list.

export const COPY_DEFAULTS = {
  "behandlinger.description": "Behandlinger og priser hos {brand}. Se alle behandlinger, og bestill time.",
  "behandlinger.eyebrow": "Behandlinger",
  "blogg.title": "Blogg",
  "blogg.description": "Artikler og råd fra {brand}.",
  "blogg.eyebrow": "Fra oss",
  "blogg.intro": "Artikler og råd fra oss i {brand}.",
  "blogg.consultation": "Vi hjelper deg gjerne med å finne det som passer for deg.",
  "konto.bookingText": "Bestill time hos oss.",
  "konto.shopText": "Se varene våre.",
  "kontakt.description": "Kontakt {brand}. Ring {phone}, send e-post eller bestill time på nett.",
  "kategori.description": "{category} hos {brand}.",
  "produkter.description": "Nettbutikken til {brand}.",
  /** Under the heading on /produkter, before the free shipping (Ryan 2026-11-26: was a customer's for everyone) */
  "produkter.intro": "",
  /** Under «Handlekurven er tom» (Ryan 2026-12-13: was a customer's for everyone) */
  "handlekurv.tom": "Ta en titt i nettbutikken, så finner du kanskje noe du liker.",
  /** The cookie consent (Ryan 2026-11-26: was a customer's words for everyone) */
  "samtykke.tittel": "Informasjonskapsler",
  "samtykke.tekst": "Godtar du, bruker vi Google Analytics til statistikk over hvordan nettsiden brukes. Vi bruker det ikke til reklame og selger ingen data, og nettsiden virker like godt uansett.",
  "gavekort.description": "Gi bort et gavekort fra {brand}. Digitalt gavekort fra {min} kr, gyldig i {years} år.",
  "gavekort.text": "Et gavekort fra {brand} kan brukes hos oss og i nettbutikken.",
  "kampanjer.description": "Aktuelle kampanjer og tilbud på behandlinger hos {brand}.",
  "kampanjer.intro": "Tidsbegrensede tilbud. Bestill time og si fra om kampanjen når du kommer.",
  // Ryan 2026-11-26 (what was a customer's own on these pages, for every business). Empty = not shown.
  /** «Godt å vite» under the treatments: paragraphs, a blank line between, links as [tekst](/side) */
  "behandlinger.notater": "",
  /** Small print under «Godt å vite» */
  "behandlinger.notater.liten": "",
  "behandlinger.usikker": "Ta kontakt, så hjelper vi deg å finne det som passer.",
  "behandlinger.usikker.knapp": "Bestill time",
  "gavekort.tittel": "Gi bort et gavekort",
  /** A picture beside the heading (a path or https); empty = none */
  "gavekort.bilde": "",
  "gavekort.bruk": "Hos oss, gjerne over flere ganger.",
  /** Where the gift card is used and bought in person, as in «kjøpe gavekort hos oss» */
  "gavekort.sted": "hos oss",
  "kundeklubb.description": "Bli gratis medlem hos {brand}, og få tilbud og nyheter først.",
  "kundeklubb.intro": "Gratis medlemskap hos {brand}. Få tilbud og nyheter før alle andre.",
  "kundeklubb.bilde": "",
  /** The members' benefits, one a line: «Tittel | Tekst». Empty = offers and news by e-mail */
  "kundeklubb.fordeler": "",
  /** Small print under the benefits */
  "kundeklubb.vilkar": "",
  /** For a member; {code} is the welcome code */
  "kundeklubb.medlem": "Du får tilbud og nyheter fra oss på e-post. Medlemskortet finner du under Min konto.",
} as const;

export type CopyKey = keyof typeof COPY_DEFAULTS;
