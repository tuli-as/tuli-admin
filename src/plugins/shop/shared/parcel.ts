// The parcel an order makes (Ryan 2026-11-29): its weight from the products' packed weights, and its
// size when it holds one kind of product with a size entered. Before this every parcel had one default
// weight, which could give the carrier's charges afterwards. Pure code, used by the order page and the label.

export interface ParcelLine {
  quantity: number;
  /** The variant's own weight, or null */
  variantWeight: number | null;
  /** The product's packed weight and size, or null */
  productWeight: number | null;
  size: { length: number | null; width: number | null; height: number | null } | null;
}

export interface Parcel {
  weightGrams: number;
  /** Units without a weight entered, counted at the default weight */
  missing: number;
  units: number;
  /** The size when every unit is the same product and it has a size; otherwise the default */
  size: { length: number; width: number; height: number } | null;
}

export function parcelOf(lines: ParcelLine[], defaultWeight: number): Parcel {
  let weight = 0;
  let missing = 0;
  let units = 0;
  for (const l of lines) {
    const q = Math.max(0, l.quantity);
    const w = l.variantWeight ?? l.productWeight;
    units += q;
    if (w) weight += w * q;
    else missing += q;
  }
  // Nothing known: one default parcel, as before
  if (units === 0 || missing === units) return { weightGrams: defaultWeight, missing, units, size: null };
  weight += missing * Math.round(defaultWeight / Math.max(1, units));
  const only = lines.length === 1 && lines[0].quantity === 1 ? lines[0].size : null;
  const size = only && only.length && only.width && only.height ? { length: only.length, width: only.width, height: only.height } : null;
  return { weightGrams: Math.max(1, Math.round(weight)), missing, units, size };
}
