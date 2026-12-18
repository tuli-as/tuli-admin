import { cityIn, initialSettings, suggestedModules, type Industry } from "./industry";
import type { TenantModules, TenantSettings } from "./types";

// The trades a business chooses between at sign-up (Ryan 2026-11-29: more choices than the five groups).
// Each belongs to one of the five industries (industry.ts), which still decide the words (words.ts), the
// starting colour and whether the journal is offered; the trade adds what is switched on from the start
// and the line under the name on the new website. The same trades as on tuli.no (bransjeData.ts in
// tuli-web), so the guides and the sign-up speak of the same businesses. Pure code, no server.

export interface Trade {
  id: string;
  label: string;
  /** The heading it stands under in the sign-up */
  group: "Skjønnhet og velvære" | "Helse" | "Trening og kurs" | "Butikk" | "Annet";
  industry: Industry;
  /** Switched on from the start, when it is not what the industry suggests */
  modules?: TenantModules;
  /** The line under the name on the new website, when it is not the industry's */
  line?: (city: string) => string;
}

const inCity = (city: string) => (city ? ` i ${city}` : "");
const BOOK: TenantModules = { pages: true, booking: true, treatments: true, giftCards: true };

export const TRADES: Trade[] = [
  // Skjønnhet og velvære: bookings with the salon's words («tjenester», «ansatt»)
  { id: "frisor", label: "Frisør", group: "Skjønnhet og velvære", industry: "salong" },
  { id: "barberer", label: "Barberer", group: "Skjønnhet og velvære", industry: "salong" },
  { id: "negler", label: "Negler", group: "Skjønnhet og velvære", industry: "salong" },
  { id: "hudpleie", label: "Hudpleie", group: "Skjønnhet og velvære", industry: "salong" },
  { id: "vipper", label: "Vipper og bryn", group: "Skjønnhet og velvære", industry: "salong" },
  { id: "massasje", label: "Massasje", group: "Skjønnhet og velvære", industry: "salong", line: (city) => `Massasje${inCity(city)}. Bestill time på nett.` },
  { id: "spa", label: "Badstue og spa", group: "Skjønnhet og velvære", industry: "salong", line: (city) => `${city ? `I ${city}. ` : ""}Bestill tid på nett, når det passer deg.` },
  // A tanning studio is drop-in: the club and gift cards, no bookings from the start
  { id: "solstudio", label: "Solstudio", group: "Skjønnhet og velvære", industry: "salong", modules: { pages: true, giftCards: true, club: true }, line: (city) => (city ? `Solstudio i ${city}.` : "Velkommen til oss.") },
  { id: "tatovering", label: "Tatovering og piercing", group: "Skjønnhet og velvære", industry: "salong", line: (city) => `${city ? `I ${city}. ` : ""}Bestill time på nett.` },

  // Helse: the clinic's words («behandlinger», «behandler»), and the journal can be asked for
  { id: "hudklinikk", label: "Hudklinikk", group: "Helse", industry: "klinikk" },
  { id: "fysioterapeut", label: "Fysioterapeut", group: "Helse", industry: "klinikk", line: (city) => `Fysioterapi${inCity(city)}. Bestill time på nett.` },
  { id: "kiropraktor", label: "Kiropraktor", group: "Helse", industry: "klinikk", line: (city) => `Kiropraktor${inCity(city)}. Bestill time på nett.` },
  { id: "tannlege", label: "Tannlege", group: "Helse", industry: "klinikk", modules: { pages: true, booking: true, treatments: true }, line: (city) => `Tannlege${inCity(city)}. Bestill time på nett.` },
  { id: "helseklinikk", label: "Helseklinikk", group: "Helse", industry: "klinikk" },

  // Trening og kurs
  { id: "personlig-trener", label: "Personlig trener", group: "Trening og kurs", industry: "salong", line: (city) => `Personlig trening${inCity(city)}. Bestill en økt på nett.` },
  { id: "yoga", label: "Yoga og trening", group: "Trening og kurs", industry: "annet", modules: { pages: true, courses: true, giftCards: true }, line: (city) => `Timer og kurs${inCity(city)}. Meld deg på på nett.` },
  { id: "kurs", label: "Kurs og arrangementer", group: "Trening og kurs", industry: "annet", line: (city) => `Kurs og arrangementer${inCity(city)}. Meld deg på på nett.` },

  // Butikk
  { id: "butikk", label: "Butikk med lokale", group: "Butikk", industry: "butikk" },
  { id: "nettbutikk", label: "Nettbutikk", group: "Butikk", industry: "nettbutikk" },

  // Annet: each with what it needs, not the courses «annet» starts with
  { id: "dyrepleie", label: "Dyrepleie", group: "Annet", industry: "salong", line: (city) => `Dyrepleie${inCity(city)}. Bestill time på nett.` },
  { id: "fotograf", label: "Fotograf", group: "Annet", industry: "annet", modules: BOOK, line: (city) => `Fotograf${inCity(city)}. Bestill fotografering på nett.` },
  { id: "restaurant", label: "Restaurant og kafé", group: "Annet", industry: "annet", modules: { pages: true, giftCards: true }, line: (city) => (city ? `Velkommen til bords i ${city}.` : "Velkommen til bords.") },
  { id: "handverker", label: "Håndverker", group: "Annet", industry: "annet", modules: { pages: true }, line: (city) => (city ? `Håndverker i ${city}. Ta kontakt for et tilbud.` : "Ta kontakt for et tilbud.") },
  { id: "annet", label: "Noe annet", group: "Annet", industry: "annet", modules: { pages: true } },
];

export const TRADE_GROUPS = ["Skjønnhet og velvære", "Helse", "Trening og kurs", "Butikk", "Annet"] as const;

/**
 * The trade for what a sign-up chose. The five industries are trades too («klinikk» and «salong» from
 * sign-ups before the trades, and from the simulated businesses), so an old choice still resolves.
 */
export function tradeOf(id: string): Trade | null {
  const found = TRADES.find((t) => t.id === id);
  if (found) return found;
  if (id === "klinikk") return { id, label: "Klinikk", group: "Helse", industry: "klinikk" };
  if (id === "salong") return { id, label: "Frisør, salong eller studio", group: "Skjønnhet og velvære", industry: "salong" };
  return null;
}

/** What is switched on from the start for a trade */
export const tradeModules = (trade: Trade): TenantModules => trade.modules ?? suggestedModules(trade.industry);

/**
 * The settings a new business starts with (initialSettings), with its trade: the industry's words and
 * colour, and the trade's own line under the name. `chosen` is what the sign-up stored: a trade, or one
 * of the five industries from before the trades.
 */
export function startSettings(input: { siteUrl: string; companyName: string; orgNumber: string; address: string; email: string; chosen: string }): TenantSettings {
  const trade = tradeOf(input.chosen) ?? tradeOf("annet")!;
  const base = initialSettings({ ...input, industry: trade.industry });
  return {
    ...base,
    trade: trade.id,
    content: trade.line ? { ...base.content, hero: { ...base.content?.hero, text: trade.line(cityIn(input.address)) } } : base.content,
  };
}
