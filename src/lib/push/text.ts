import { formatPrice } from "@/lib/utils";

// What a push notification says (docs/mobilapp.md). The text goes through Expo, Apple and Google, and
// shows on a locked phone, so it never has the customer's name, what was bought or booked (a
// clinic's service can be a health matter), a message from a customer, or anything from the journal:
// only the kind, the order number, the amount and the time. The rest is seen after the tap, logged
// in. Pure code, tested in text.test.ts.

const kr = (ore: number) => formatPrice(Math.round(ore) / 100);

const when = new Intl.DateTimeFormat("nb-NO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export interface PushText {
  body: string;
  /** Where the tap goes: an address in the admin, or in drift */
  href: string;
}

export const orderText = (id: number, totalOre: number): PushText => ({ body: `Ny ordre #${id} · ${kr(totalOre)}`, href: `/admin/ordrer/${id}` });

export const giftCardText = (id: number, amountOre: number): PushText => ({ body: `Gavekort solgt · ${kr(amountOre)}`, href: `/admin/gavekort/${id}` });

/** «Ny time · tor. 4. des., 14:00»: the time only, never the service or the customer */
export const bookingText = (id: number, startsAt: Date): PushText => ({ body: `Ny time · ${when.format(startsAt)}`, href: `/admin/booking/time/${id}` });

export const courseText = (courseId: number): PushText => ({ body: "Ny påmelding på et kurs", href: `/admin/kurs/${courseId}` });

export const customerText = (member: boolean): PushText => ({ body: member ? "Nytt medlem i kundeklubben" : "Ny kunde", href: "/admin/kunder" });

/** A customer cancelled: the time only */
export const cancelText = (id: number, startsAt: Date): PushText => ({ body: `Avbestilt time · ${when.format(startsAt)}`, href: `/admin/booking/time/${id}` });

const n = new Intl.NumberFormat("nb-NO");
const plural = (count: number, one: string, many: string) => `${n.format(count)} ${count === 1 ? one : many}`;
const hhmm = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

/** Paid orders that have waited a day to be sent */
export const notSentText = (ids: number[]): PushText =>
  ids.length === 1
    ? { body: `Ordre #${ids[0]} er ikke sendt ennå, betalt for et døgn siden`, href: `/admin/ordrer/${ids[0]}` }
    : { body: `${plural(ids.length, "ordre", "ordrer")} er ikke sendt ennå, betalt for et døgn siden`, href: "/admin/ordrer" };

/** A product (never who bought it) that is sold out, or nearly */
export const stockText = (productId: number, name: string, left: number): PushText => ({
  body: left <= 0 ? `Utsolgt: ${name.trim().slice(0, 60)}` : `Lite igjen: ${name.trim().slice(0, 60)} (${n.format(left)} igjen)`,
  href: `/admin/produkter/${productId}`,
});

export const expiringText = (count: number, balanceOre: number, days: number): PushText => ({
  body: `${plural(count, "gavekort", "gavekort")} går ut om ${days} dager · ${kr(balanceOre)} til gode`,
  href: "/admin/gavekort",
});

/** «I dag: 9 timer, første kl. 09:00» */
export const morningText = (count: number, first: Date): PushText => ({
  body: `I dag: ${plural(count, "time", "timer")}, første kl. ${hhmm.format(first)}`,
  href: "/admin/booking",
});

/** «+18 %» against the period before, or nothing when there is nothing to compare with */
export function change(now: number, before: number): string {
  if (before <= 0) return "";
  const p = Math.round(((now - before) / before) * 100);
  return ` (${p > 0 ? "+" : p < 0 ? "−" : "±"}${n.format(Math.abs(p))} %)`;
}

export interface DayFigures {
  salesOre: number;
  visits: number;
  /** Bookings that day, or null without booking */
  bookings: number | null;
}

/** The evening report (Ryan 2026-11-30): sales and visits on the website today */
export function eveningText(f: DayFigures): PushText {
  const parts = [`${kr(f.salesOre)} i salg`, plural(f.visits, "besøk på nettsiden", "besøk på nettsiden")];
  if (f.bookings !== null) parts.push(plural(f.bookings, "time", "timer"));
  return { body: `I dag: ${parts.join(" · ")}`, href: "/admin/statistikk" };
}

export interface PeriodFigures {
  salesOre: number;
  prevSalesOre: number;
  visits: number;
  prevVisits: number;
}

/** «Uken som gikk: 12 400 kr (+18 %) · 1 530 besøk (−4 %)» */
export function periodText(label: string, f: PeriodFigures): PushText {
  return {
    body: `${label}: ${kr(f.salesOre)}${change(f.salesOre, f.prevSalesOre)} · ${plural(f.visits, "besøk", "besøk")}${change(f.visits, f.prevVisits)}`,
    href: "/admin/statistikk",
  };
}

export const recordText = (salesOre: number): PushText => ({ body: `Rekorddag: ${kr(salesOre)} i salg i dag, mer enn noen dag det siste året`, href: "/admin/statistikk" });

export const signupText = (company: string): PushText => ({ body: `Ny registrering: ${company.trim().slice(0, 80)}`, href: "/drift/registreringer" });

export const moduleText = (company: string, module: string, tenantId: string): PushText => ({ body: `${company.trim().slice(0, 80)} ber om ${module.toLowerCase()}`, href: `/drift/bedrifter/${tenantId}` });

/** A business's notification in drift: «Linde Hudklinikk: Ny ordre #1042 · 1 249 kr», and the tap opens the business in drift */
export const driftMirrorText = (company: string, tenantId: string, text: PushText): PushText => ({
  body: `${company.trim().slice(0, 40)}: ${text.body}`,
  href: `/drift/bedrifter/${tenantId}`,
});

/** From tuli.no (the chat and the onboarding): never the message itself */
export const TULI_NO_KINDS = {
  chat: "Ny samtale i chatten på tuli.no",
  menneske: "Noen i chatten vil snakke med et menneske",
  melding: "Ny melding i chatten på tuli.no",
  henvendelse: "Ny henvendelse fra tuli.no",
  bestilling: "Ny bestilling fra tuli.no",
} as const;
export type TuliNoKind = keyof typeof TULI_NO_KINDS;
export const isTuliNoKind = (k: unknown): k is TuliNoKind => typeof k === "string" && Object.hasOwn(TULI_NO_KINDS, k);

export const tuliNoText = (kind: TuliNoKind, conversation?: string | null): PushText => ({
  body: TULI_NO_KINDS[kind],
  href: conversation && /^[A-Za-z0-9_-]{1,80}$/.test(conversation) ? `/drift/henvendelser/chat/${conversation}` : "/drift/henvendelser",
});

/**
 * Who may get push before Ryan says yes for the businesses' own people (docs/mobilapp.md): only
 * Tuli's own addresses, also in tests. APP_PUSH_FOR_ALL=1 opens it for everyone.
 */
export function pushAllowed(email: string, tuliPeople: readonly string[], forAll: boolean): boolean {
  const e = email.trim().toLowerCase();
  return forAll || tuliPeople.includes(e) || /@tuli\.no$/.test(e);
}
