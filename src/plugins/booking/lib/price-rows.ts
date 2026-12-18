// The bookable choices a treatment's price list gives: one per price, with its name and length. Pure, shared by
// «Sett opp timebestilling» / «Lag fra prisene» and by saving a treatment (simulering 2026-12-01: a salon changed
// its prices under Tjenester, and customers would still have been asked the old ones).

import type { PriceGroup } from "@/lib/treatment-types";
import { firstDuration } from "./duration";

export interface PriceRow {
  /** The name the choice gets now */
  name: string;
  /** The name choices were given before 2026-12-01, so older ones are still found */
  legacyName: string;
  price: number;
  /** The length written on the price or on the treatment; null when neither says */
  durationMin: number | null;
}

const LENGTH_WORDS = /[\d.,()–-]|\b(minutter|minutt|min|timer|time|og|t|h)\b/gi;

/** The length written on a price («PT-time 60 min», «Heldag 7 timer»), else on the treatment */
function lengthOf(label: string, treatmentDuration: string): number | null {
  const own = firstDuration(label);
  if (own && own >= 5 && own <= 600) return own;
  const shared = firstDuration(treatmentDuration);
  return shared && shared >= 5 && shared <= 600 ? shared : null;
}

export function priceRows(treatment: { name: string; prices: PriceGroup[]; duration: string }): PriceRow[] {
  const groups = treatment.prices ?? [];
  const single = groups.reduce((n, g) => n + g.items.length, 0) === 1;
  return groups.flatMap((group) =>
    group.items.map((item) => {
      const legacyName = group.title && group.items.length > 1 ? `${group.title}: ${item.label}` : item.label;
      // The treatment's own name when it has one price, or when the price only says how long («60 minutter»:
      // the calendar showed «60 minutter» and «Barn under 12»)
      const onlyLength = firstDuration(item.label) !== null && !item.label.replace(LENGTH_WORDS, "").trim();
      const name = single || !item.label.trim() ? treatment.name : onlyLength ? `${treatment.name}, ${legacyName}` : legacyName;
      const title = group.items.length === 1 ? (group.title ?? "") : "";
      return { name, legacyName, price: item.price, durationMin: lengthOf(`${item.label} ${title}`, treatment.duration) };
    })
  );
}
