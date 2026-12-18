// Treatment data shapes, shared by the public pages, the admin and the example data.
// Safe to import in client components (no database code here).

export interface PriceItem {
  label: string;
  price: number;
  /** Starting price ("fra") */
  from?: boolean;
  /** Text after the price, e.g. "per behandling" */
  suffix?: string;
}

export interface PriceGroup {
  title?: string;
  items: PriceItem[];
}

export interface TreatmentFacts {
  duration?: string; // "Behandlingstid", e.g. "15–30 min"
  anesthesia?: string; // "Bedøvelse"
  sessions?: string; // "Estimert antall"
  downtime?: string; // "Nedetid"
}

export interface TreatmentSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

/** Content of the treatment page */
export interface TreatmentDetail {
  /** 1–2 sentence intro shown under the page title */
  lead: string;
  facts: TreatmentFacts;
  /** Short benefit bullets ("Behandlingen kan gi") */
  benefits?: string[];
  /** One sentence on who it suits */
  suitableFor?: string;
  /** "Før/Under/Etter behandling" are shown as steps, "Resultat" as a box */
  sections: TreatmentSection[];
}

export interface Treatment {
  /** Database id */
  id?: number;
  slug: string;
  name: string;
  /** Short text for the list of treatments */
  description: string;
  duration?: string;
  note?: string;
  prices: PriceGroup[];
  /** Picture for the treatment page (optional) */
  image?: string;
  detail?: TreatmentDetail;
  published?: boolean;
}

export interface TreatmentGroup {
  slug: string;
  name: string;
  /** Short label for cards and chips */
  shortName: string;
  intro: string;
  /** Colour and icon keys (src/lib/treatment-theme.ts); empty = the category's default */
  color?: string;
  icon?: string;
  treatments: Treatment[];
}

/** Lowest price across all of a treatment's price items (0 when it has none) */
export function lowestPrice(treatment: Pick<Treatment, "prices">): number {
  const prices = treatment.prices.flatMap((g) => g.items.map((i) => i.price));
  return prices.length ? Math.min(...prices) : 0;
}

/** True when the lowest price should be shown as "fra" (several prices or a starting price). */
export function hasFromPrice(treatment: Pick<Treatment, "prices">): boolean {
  return treatment.prices.some((g) => g.items.length > 1 || g.items[0]?.from);
}
