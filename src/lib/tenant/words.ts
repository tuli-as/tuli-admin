import { tradeOf } from "./trades";
import type { TenantSettings } from "./types";

// The words a business's admin and website use for its place, its people and what it sells, by industry
// (simulering 2026-11-28: a hair salon and a shop were told about «behandlere», «lasere» and «klinikken»).
// Pure, for the server and the browser. Clinics keep the words they have.

export type WordIndustry = NonNullable<TenantSettings["industry"]>;

export interface Words {
  /** «klinikken», «salongen», «butikken», «bedriften» */
  place: string;
  /** «i klinikken», «i salongen», «i butikken», «hos oss» */
  atPlace: string;
  /** What is on the price list: «behandling» / «tjeneste» */
  service: string;
  services: string;
  /** «behandlingen» / «tjenesten» */
  theService: string;
  Service: string;
  Services: string;
  /** Who customers book with: «behandler» / «ansatt» */
  staff: string;
  staffPlural: string;
  theStaff: string;
  Staff: string;
  StaffPlural: string;
  /** An example title for a person: «Sykepleier», «Frisør» */
  titleExample: string;
  /** What a booking may need besides a person */
  Resources: string;
  resources: string;
  resourceExample: string;
  resourceTypeExample: string;
  resourceNote: string;
  /** An example price line */
  priceExample: string;
  /** An example category on the price list: «Klipp», «Konsultasjon» */
  categoryExample: string;
  /** An example course name */
  courseExample: string;
  /** Health information is a matter here: warn against it in free text */
  health: boolean;
}

const CLINIC: Words = {
  place: "klinikken",
  atPlace: "i klinikken",
  service: "behandling",
  services: "behandlinger",
  theService: "behandlingen",
  Service: "Behandling",
  Services: "Behandlinger",
  staff: "behandler",
  staffPlural: "behandlere",
  theStaff: "behandleren",
  Staff: "Behandler",
  StaffPlural: "Behandlere",
  titleExample: "Sykepleier",
  Resources: "Rom og maskiner",
  resources: "rom og maskiner",
  resourceExample: "Laser 1",
  resourceTypeExample: "Laser",
  resourceNote: "En tjeneste kan kreve et ledig rom eller en ledig maskin av en type. To like lasere er to maskiner med samme type.",
  priceExample: "F.eks. 1 område",
  categoryExample: "Konsultasjon",
  courseExample: "Kurs for nybegynnere",
  health: true,
};

const SERVICES = {
  service: "tjeneste",
  services: "tjenester",
  theService: "tjenesten",
  Service: "Tjeneste",
  Services: "Tjenester",
  staff: "ansatt",
  staffPlural: "ansatte",
  theStaff: "den ansatte",
  Staff: "Ansatt",
  StaffPlural: "Ansatte",
  courseExample: "Kurs for nybegynnere",
  health: false,
};

const WORDS: Record<WordIndustry, Words> = {
  klinikk: CLINIC,
  salong: {
    ...SERVICES,
    place: "salongen",
    atPlace: "i salongen",
    titleExample: "Frisør",
    Resources: "Stoler og rom",
    resources: "stoler og rom",
    resourceExample: "Stol 1",
    resourceTypeExample: "Frisørstol",
    resourceNote: "En tjeneste kan kreve en ledig stol eller et ledig rom av en type. To like stoler er to av samme type.",
    priceExample: "F.eks. Kort hår",
    categoryExample: "Klipp",
  },
  butikk: {
    ...SERVICES,
    place: "butikken",
    atPlace: "i butikken",
    titleExample: "Butikkmedarbeider",
    Resources: "Rom og utstyr",
    resources: "rom og utstyr",
    resourceExample: "Rom 1",
    resourceTypeExample: "Rom",
    resourceNote: "En tjeneste kan kreve et ledig rom eller ledig utstyr av en type. To like rom er to av samme type.",
    priceExample: "F.eks. Standard",
    categoryExample: "Rådgivning",
  },
  nettbutikk: {
    ...SERVICES,
    place: "butikken",
    atPlace: "hos oss",
    titleExample: "Kundeveileder",
    Resources: "Rom og utstyr",
    resources: "rom og utstyr",
    resourceExample: "Rom 1",
    resourceTypeExample: "Rom",
    resourceNote: "En tjeneste kan kreve et ledig rom eller ledig utstyr av en type. To like rom er to av samme type.",
    priceExample: "F.eks. Standard",
    categoryExample: "Rådgivning",
  },
  annet: {
    ...SERVICES,
    place: "bedriften",
    atPlace: "hos oss",
    titleExample: "Kursholder",
    Resources: "Rom og utstyr",
    resources: "rom og utstyr",
    resourceExample: "Rom 1",
    resourceTypeExample: "Rom",
    resourceNote: "En tjeneste kan kreve et ledig rom eller ledig utstyr av en type. To like rom er to av samme type.",
    priceExample: "F.eks. Standard",
    categoryExample: "Kurs",
  },
};

type PlaceWords = Pick<Words, "place" | "atPlace" | "titleExample" | "Resources" | "resources" | "resourceExample" | "resourceTypeExample" | "resourceNote" | "priceExample" | "categoryExample">;

/** A place word, an example of what a booking may need besides a person, and examples for the price list */
const placeWords = (place: string, atPlace: string, titleExample: string, Resources: string, resourceExample: string, resourceTypeExample: string, priceExample: string, categoryExample: string): PlaceWords => ({
  place,
  atPlace,
  titleExample,
  Resources,
  resources: Resources.toLowerCase(),
  resourceExample,
  resourceTypeExample,
  resourceNote: `En tjeneste kan kreve noe ledig av en type, for eksempel ${resourceTypeExample.toLowerCase()}. To like er to av samme type.`,
  priceExample: `F.eks. ${priceExample}`,
  categoryExample,
});

/**
 * The trades whose group's words do not fit (simulering 2026-11-29, V1 and F4: a personal trainer, a spa
 * and a tattoo studio were told about «salongen», «Frisørstol» and the title «Frisør»; a photographer got
 * «Kursholder»). The trade's own place and examples; the rest (tjeneste/behandling, ansatt/behandler,
 * health) stays the group's. A trade not listed has its group's words.
 */
const TRADE_WORDS: Record<string, Partial<Words>> = {
  frisor: { titleExample: "Frisør" },
  barberer: placeWords("barbershopen", "i barbershopen", "Barberer", "Stoler og rom", "Stol 1", "Barberstol", "Skjegg og klipp", "Skjegg"),
  negler: placeWords("salongen", "i salongen", "Negletekniker", "Bord og rom", "Bord 1", "Neglebord", "Gelé, hele hånden", "Negler"),
  hudpleie: placeWords("salongen", "i salongen", "Hudterapeut", "Benker og rom", "Rom 1", "Behandlingsbenk", "Ansiktsbehandling, 60 minutter", "Ansikt"),
  vipper: placeWords("salongen", "i salongen", "Vippestylist", "Benker og rom", "Benk 1", "Behandlingsbenk", "Vippeløft", "Vipper"),
  massasje: placeWords("studioet", "i studioet", "Massør", "Rom og benker", "Rom 1", "Massasjebenk", "60 minutter", "Massasje"),
  spa: placeWords("stedet", "hos oss", "Vert", "Badstuer og rom", "Badstue 1", "Badstue", "2 timer", "Badstue"),
  solstudio: placeWords("studioet", "i studioet", "Medarbeider", "Solsenger og rom", "Seng 1", "Solseng", "10 minutter", "Solarium"),
  tatovering: placeWords("studioet", "i studioet", "Tatovør", "Stoler og rom", "Stol 1", "Tatoveringsstol", "Liten tatovering", "Tatovering"),
  "personlig-trener": { ...placeWords("studioet", "hos oss", "Personlig trener", "Saler og utstyr", "Sal 1", "Treningssal", "60 minutter", "Personlig trening"), courseExample: "Styrketrening i gruppe" },
  dyrepleie: placeWords("salongen", "i salongen", "Dyrepleier", "Bord og rom", "Bord 1", "Trimmebord", "Liten hund", "Hund"),
  fysioterapeut: placeWords("klinikken", "i klinikken", "Fysioterapeut", "Rom og utstyr", "Rom 1", "Behandlingsrom", "45 minutter", "Fysioterapi"),
  kiropraktor: placeWords("klinikken", "i klinikken", "Kiropraktor", "Rom og utstyr", "Rom 1", "Behandlingsrom", "Første konsultasjon", "Konsultasjon"),
  tannlege: placeWords("klinikken", "i klinikken", "Tannlege", "Stoler og rom", "Stol 1", "Tannlegestol", "Undersøkelse", "Undersøkelse"),
  helseklinikk: placeWords("klinikken", "i klinikken", "Sykepleier", "Rom og utstyr", "Rom 1", "Behandlingsrom", "30 minutter", "Konsultasjon"),
  yoga: { ...placeWords("studioet", "i studioet", "Instruktør", "Saler og rom", "Sal 1", "Sal", "Drop-in", "Yoga"), courseExample: "Yin yoga for nybegynnere" },
  // «Annet» was «Kurs og arrangementer» before the trades, so the group keeps the course words; «Noe annet» does not
  annet: { titleExample: "Daglig leder", categoryExample: "Rådgivning" },
  fotograf: { ...placeWords("studioet", "i studioet", "Fotograf", "Studio og utstyr", "Studio 1", "Fotostudio", "Portrett, 1 time", "Portrett"), courseExample: "Fotokurs for nybegynnere" },
  restaurant: { ...placeWords("restauranten", "hos oss", "Kokk", "Rom og bord", "Rom 1", "Selskapslokale", "Treretters meny", "Selskap"), courseExample: "Vinsmaking" },
  handverker: placeWords("bedriften", "hos oss", "Håndverker", "Rom og utstyr", "Bil 1", "Servicebil", "Befaring", "Befaring"),
};

/**
 * The business's industry for its words: what it chose at sign-up, or for those set up by Tuli and
 * older sign-ups, a shop when Google sees it as one, otherwise a clinic.
 */
export function wordIndustry(settings: Pick<TenantSettings, "industry" | "schema">): WordIndustry {
  return settings.industry ?? (settings.schema?.type === "Store" ? "butikk" : "klinikk");
}

/** The words for a business: its group's, with its trade's own place and examples (TRADE_WORDS) */
export function wordsFor(settings: Pick<TenantSettings, "industry" | "schema" | "trade">): Words {
  const group = WORDS[wordIndustry(settings)];
  // Only a trade of the business's own group: an industry changed later keeps its words
  const own = settings.trade && tradeOf(settings.trade)?.industry === wordIndustry(settings) ? TRADE_WORDS[settings.trade] : undefined;
  return own ? { ...group, ...own } : group;
}

/**
 * The product page's two text fields. Neutral for businesses that chose another industry than a clinic
 * at sign-up; those set up by Tuli (no industry stored) keep «Ingredienser».
 */
export function productFieldLabels(settings: Pick<TenantSettings, "industry">): { ingredients: string; howToUse: string } {
  return settings.industry && settings.industry !== "klinikk"
    ? { ingredients: "Materialer og innhold", howToUse: "Bruk og stell" }
    : { ingredients: "Ingredienser", howToUse: "Slik bruker du produktet" };
}

/** The section titles the clinic's page for a service shows as steps («Før/Under/Etter behandling») and a box («Resultat») */
const CLINIC_SECTIONS = ["Før behandling", "Under behandling", "Etter behandling", "Resultat", "Mer informasjon"];

export interface ServiceForm {
  /** «Bedøvelse», «Nedetid», «Antall behandlinger» and the clinic's steps */
  clinicFields: boolean;
  categoryExample: string;
  noteExample: string;
  /** Suggested section titles */
  sectionTitles: string[];
}

/**
 * The form for a service on the price list (simulering 2026-11-29, V3: a barber was asked for «Bedøvelse»
 * and «Nedetid», and a chiropractor got «Klipp» as the category example). Clinics have the clinic's
 * fields; the rest their own examples. Those set up by Tuli (no industry stored) keep the form they have.
 */
export function serviceFormFor(settings: Pick<TenantSettings, "industry" | "schema" | "trade">): ServiceForm {
  if (!settings.industry) {
    return { clinicFields: true, categoryExample: "Klipp", noteExample: "Nye kunder: resept 400 kr (gjelder i 1 år).", sectionTitles: CLINIC_SECTIONS };
  }
  const clinic = settings.industry === "klinikk";
  return {
    clinicFields: clinic,
    categoryExample: wordsFor(settings).categoryExample,
    noteExample: "Studenter får 10 % rabatt.",
    sectionTitles: clinic ? CLINIC_SECTIONS : ["Slik foregår det", "Før du kommer", "Etter timen", "Mer informasjon"],
  };
}
