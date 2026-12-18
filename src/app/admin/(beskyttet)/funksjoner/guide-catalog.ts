import { SELF_SERVE_MODULES, type Industry } from "@/lib/tenant/industry";
import { tradeModules, tradeOf, type Trade } from "@/lib/tenant/trades";
import type { TenantSettings } from "@/lib/tenant/types";
import type { OwnSelfServeId } from "@/plugins/registry";

// The guides on Oversikt (Ryan 2026-11-29): one per industry, and some for everyone, each with the
// functions it uses. The steps themselves come from guides.ts (per function), so a guide says only what the
// platform does today. The long versions are written for tuli.no under Kunnskap (src/content/guider in
// tuli-web, same slugs) for Google; a guide links there once it is published (PUBLISHED_ON_TULI).

export interface CatalogGuide {
  slug: string;
  title: string;
  /** One line on the card */
  short: string;
  /** The industries it is for; empty = everyone */
  industries: Industry[];
  modules: OwnSelfServeId[];
  /** A few sentences at the top of the guide */
  intro: string;
  /** Round pictures of the trades it is for (public/tuli/bransjer, the same Unsplash photos as on tuli.no) */
  images: string[];
  /** Who it is for, when it is one trade («Personlig trener»); otherwise the industries' names */
  who?: string;
}

const img = (name: string) => `/tuli/bransjer/${name}.webp`;

export const GUIDES: CatalogGuide[] = [
  {
    slug: "kom-i-gang-frisor-og-salong",
    images: ["frisor","barberer","negler"].map(img),
    title: "Kom i gang: frisør og salong",
    short: "Timebestilling på nett, prislisten og gavekort.",
    industries: ["salong"],
    modules: ["booking", "treatments", "giftCards", "campaigns"],
    intro: "Kundene bestiller time selv på nettsiden, døgnet rundt, og ser prisene før de kommer. Gavekort og kampanjer gir flere besøk i rolige perioder.",
  },
  {
    slug: "kom-i-gang-klinikk",
    images: ["helseklinikk","hudklinikk","fysioterapeut"].map(img),
    title: "Kom i gang: klinikk",
    short: "Timebestilling, behandlinger med priser, gavekort og kampanjer.",
    industries: ["klinikk"],
    modules: ["booking", "treatments", "giftCards", "campaigns"],
    intro: "Pasientene bestiller time selv, med behandlingen og hos hvem de vil, og får bekreftelse og påminnelse på e-post. Behandlingene står med priser på nettsiden.",
  },
  {
    slug: "kom-i-gang-butikk-med-lokale",
    images: ["butikk"].map(img),
    title: "Kom i gang: butikk med lokale",
    short: "Nettbutikk ved siden av butikken, gavekort og rabattkoder.",
    industries: ["butikk"],
    modules: ["shop", "giftCards", "discountCodes"],
    intro: "Selg de samme varene på nett som i butikken, og la kundene hente selv eller få dem sendt. Gavekortene kan brukes både på nett og hos dere.",
  },
  {
    slug: "kom-i-gang-nettbutikk",
    images: ["nettbutikk"].map(img),
    title: "Kom i gang: nettbutikk",
    short: "Fra første vare til første ordre: frakt, betaling og rabattkoder.",
    industries: ["nettbutikk"],
    modules: ["shop", "discountCodes", "newsletter", "giftCards"],
    intro: "Legg inn varene, sett frakten og betalingen, og gå live. Rabattkoder og nyhetsbrev får kundene til å handle igjen.",
  },
  {
    slug: "kom-i-gang-kurs-og-arrangementer",
    images: ["yoga","personlig-trener"].map(img),
    title: "Kom i gang: kurs og arrangementer",
    short: "Kurs med plasser, betaling ved påmelding og venteliste.",
    industries: ["annet"],
    modules: ["courses"],
    intro: "Lag en kurskveld, en kursrekke eller faste timer hver uke. Kundene melder seg på og betaler, og er det fullt, setter de seg på venteliste.",
  },
  {
    slug: "selg-gavekort-pa-nett",
    images: ["massasje","hudpleie"].map(img),
    title: "Selg gavekort på nett",
    short: "Kundene kjøper gavekort og får dem på e-post med en kode.",
    industries: [],
    modules: ["giftCards"],
    intro: "Gavekort er salg før kunden har vært hos dere. De kjøpes på nettsiden, sendes på e-post, og koden kan brukes hos dere og i nettbutikken.",
  },
  {
    slug: "faste-kunder-med-kundeklubb-og-nyhetsbrev",
    images: ["solstudio","negler"].map(img),
    title: "Faste kunder med kundeklubb og nyhetsbrev",
    short: "Bonus når de handler, og nyhetsbrev til dem som vil ha det.",
    industries: [],
    modules: ["club", "newsletter"],
    intro: "Det er lettere å få en kunde tilbake enn å finne en ny. Medlemmene tjener bonus når de handler, og nyhetsbrevet minner dem på dere.",
  },
  {
    slug: "kampanjer-og-rabattkoder",
    images: ["hudpleie","butikk"].map(img),
    title: "Kampanjer og rabattkoder",
    short: "Tilbud i en periode, og koder kundene skriver i handlekurven.",
    industries: [],
    modules: ["campaigns", "discountCodes"],
    intro: "En kampanje setter ned prisen i en periode, og kampanjeprisen vises ved siden av den vanlige. En rabattkode gir rabatt til dem som har koden.",
  },
];

/**
 * The guides that are published on tuli.no (tuli-web PR #141, published 2026-11-29); the admin links to them only
 * then (no link to a draft), and the guide in the documentation gets its canonical there (src/lib/docs/crawl.ts).
 * A slug here must exist under tuli.no/kunnskap/guider.
 */
const PUBLISHED_ON_TULI: string[] = [
  "kom-i-gang-frisor-og-salong",
  "kom-i-gang-klinikk",
  "kom-i-gang-butikk-med-lokale",
  "kom-i-gang-nettbutikk",
  "kom-i-gang-kurs-og-arrangementer",
  "selg-gavekort-pa-nett",
  "faste-kunder-med-kundeklubb-og-nyhetsbrev",
  "kampanjer-og-rabattkoder",
  "kom-i-gang-massasje",
  "kom-i-gang-badstue-og-spa",
  "kom-i-gang-solstudio",
  "kom-i-gang-tatovering-og-piercing",
  "kom-i-gang-personlig-trener",
  "kom-i-gang-dyrepleie",
  "kom-i-gang-fotograf",
  "kom-i-gang-restaurant",
  "kom-i-gang-handverker",
];

/** The guide's page on tuli.no, when it is published there */
export const tuliUrl = (slug: string) => (PUBLISHED_ON_TULI.includes(slug) ? `https://tuli.no/kunnskap/guider/${slug}` : null);

/**
 * The trades the guide for their industry does not fit (simulering 2026-11-29, V1 and V2): a personal
 * trainer and a tattoo studio got «Kom i gang: frisør og salong», a solarium got timebestilling it does not
 * have, and a restaurant, a craftsman and a photographer were asked for their trade again. Each gets a
 * guide of its own, with the functions it starts with (trades.ts) and a few words on what they give.
 * Only what the platform does today.
 */
const TRADE_GUIDES: Record<string, { short: string; intro: string; image?: string }> = {
  massasje: { image: "massasje", short: "Timebestilling på nett, prislisten og gavekort.", intro: "Kundene bestiller massasje selv på nettsiden, døgnet rundt, og ser varighet og pris før de kommer. Gavekort er en vanlig gave, og kan kjøpes på nettsiden." },
  spa: { short: "Bestilling på nett, prislisten og gavekort.", intro: "Gjestene bestiller tid selv på nettsiden og ser prisene før de kommer. Gavekort kan kjøpes på nett og sendes på e-post." },
  solstudio: { image: "solstudio", short: "Nettsiden, gavekort og kundeklubb.", intro: "Nettsiden viser hvem dere er, hvor dere er og når dere har åpent. Gavekort kan kjøpes på nett, og medlemmene i kundeklubben tjener bonus når de handler på nett." },
  tatovering: { short: "Timebestilling på nett, prislisten og gavekort.", intro: "Kundene bestiller time selv på nettsiden og ser prisene før de kommer. Gavekort kan kjøpes på nett og sendes på e-post." },
  "personlig-trener": { image: "personlig-trener", short: "Økter på nett, prislisten og gavekort.", intro: "Kundene bestiller økter selv på nettsiden, når det passer dem, og ser prisene før de kommer. Gavekort kan kjøpes på nett." },
  dyrepleie: { short: "Timebestilling på nett, prislisten og gavekort.", intro: "Dyreeierne bestiller time selv på nettsiden og ser prisene før de kommer. Gavekort kan kjøpes på nett." },
  fotograf: { short: "Bestilling av fotografering, prislisten og gavekort.", intro: "Kundene bestiller fotografering selv på nettsiden og ser prisene før de kommer. Gavekort kan kjøpes på nett og sendes på e-post." },
  restaurant: { short: "Nettsiden og gavekort.", intro: "Nettsiden viser hvem dere er, hvor dere er og hvordan gjestene når dere. Gavekort kan kjøpes på nett og brukes hos dere." },
  handverker: { short: "Nettsiden som viser hva dere gjør.", intro: "Nettsiden viser hva dere gjør, hvor dere holder til og hvordan kundene tar kontakt for et tilbud." },
  annet: { short: "Nettsiden, og det dere trenger i tillegg.", intro: "Nettsiden viser hva dere gjør og hvordan kundene når dere. Flere funksjoner kan slås på under Alle funksjoner." },
};

/** The trades whose guide has another address on tuli.no than its id, so both places use the same slug */
const TULI_SLUG: Record<string, string> = { spa: "badstue-og-spa", tatovering: "tatovering-og-piercing" };
const tradeSlug = (id: string) => `kom-i-gang-${TULI_SLUG[id] ?? id}`;
/** The trade a trade guide's slug belongs to */
const tradeOfSlug = (rest: string) => tradeOf(Object.entries(TULI_SLUG).find(([, s]) => s === rest)?.[0] ?? rest);

/** The guide of a trade in TRADE_GUIDES: its functions in the usual order */
function tradeGuide(trade: Trade): CatalogGuide | undefined {
  const own = TRADE_GUIDES[trade.id];
  if (!own) return undefined;
  const on = tradeModules(trade);
  return {
    slug: tradeSlug(trade.id),
    title: `Kom i gang: ${trade.label.toLowerCase()}`,
    short: own.short,
    industries: [trade.industry],
    who: trade.label,
    modules: SELF_SERVE_MODULES.filter((m): m is OwnSelfServeId => Boolean(on[m])),
    intro: own.intro,
    images: own.image ? [img(own.image)] : [],
  };
}

export const guideBySlug = (slug: string): CatalogGuide | undefined => {
  const found = GUIDES.find((g) => g.slug === slug);
  if (found) return found;
  const trade = slug.startsWith("kom-i-gang-") ? tradeOfSlug(slug.slice("kom-i-gang-".length)) : null;
  return trade ? tradeGuide(trade) : undefined;
};

/** The guide for an industry: the one made for it, or the first for everyone */
export const guideForIndustry = (industry?: Industry) => GUIDES.find((g) => industry && g.industries.includes(industry));

/** The guide for a business: its trade's own guide, else its industry's */
export function guideForBusiness(settings: Pick<TenantSettings, "industry" | "trade">): CatalogGuide | undefined {
  const trade = settings.trade ? tradeOf(settings.trade) : null;
  if (trade && trade.industry === settings.industry) return tradeGuide(trade) ?? guideForIndustry(trade.industry);
  return guideForIndustry(settings.industry);
}

/** The industries the guides can be filtered on, in the order of the chips */
export const GUIDE_INDUSTRIES: { id: Industry | "alle-bransjer"; label: string; image?: string }[] = [
  { id: "salong", label: "Frisør og salong", image: img("frisor") },
  { id: "klinikk", label: "Klinikk", image: img("helseklinikk") },
  { id: "butikk", label: "Butikk", image: img("butikk") },
  { id: "nettbutikk", label: "Nettbutikk", image: img("nettbutikk") },
  { id: "annet", label: "Kurs og annet", image: img("yoga") },
  { id: "alle-bransjer", label: "For alle" },
];
