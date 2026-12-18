// Merverdiavgift (MVA) for the online shop. Prices are stored including MVA.
//
// Rates: 25 % for skin care and most goods, 15 % for food such as dietary supplements
// (kosttilskudd). Each product has its rate, copied onto the order line when sold.
//
// Discount codes lower the price of the goods, so they are spread over the rates in proportion
// to the value of the goods. Shipping follows the goods it carries, spread the same way. Gift
// cards are a means of payment, not a discount: an order paid partly with a gift card still has
// MVA on its full amount. Gift cards themselves can be used for both treatments and products, so
// the sale of a gift card is outside MVA; MVA is due when it is used.

/** The standard rate, and the rate for anything without one of its own */
export const VAT_RATE = 25;
export const VAT_RATES = [25, 15] as const;
export const VAT_RATE_LABELS: Record<number, string> = { 25: "25 % – de fleste varer", 15: "15 % – mat og drikke" };
/** Codes in the MVA return (mva-meldingen) for domestic sales */
export const VAT_RETURN_CODES: Record<number, string> = { 25: "3", 15: "31" };

/** The MVA part of an amount that includes MVA */
export const vatOf = (grossOre: number, rate: number = VAT_RATE) => Math.round((grossOre * rate) / (100 + rate));

export interface VatPart {
  rate: number;
  /** Incl. MVA */
  grossOre: number;
  netOre: number;
  vatOre: number;
}

export interface OrderVat {
  /** Goods after discount codes, incl. MVA */
  goodsOre: number;
  /** Shipping incl. MVA */
  shippingOre: number;
  /** The sale incl. MVA: goods + shipping. Gift cards are part of the payment of this */
  salesOre: number;
  /** Amount excl. MVA (the basis) */
  netOre: number;
  vatOre: number;
  /** Per rate, highest first */
  byRate: VatPart[];
}

/** Splits `total` over `weights` in proportion, in whole øre, so the parts add up exactly */
function spread(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map((_, i) => (i === 0 ? total : 0));
  const parts = weights.map((w) => Math.floor((total * w) / sum));
  let rest = total - parts.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % parts.length, rest--) parts[i] += 1;
  return parts;
}

export interface VatLine {
  unitPriceOre: number;
  quantity: number;
  vatRate?: number | null;
}

/**
 * MVA on a sale. `lines` are the goods (any order line or cart line); without lines, everything
 * counts at the standard rate (orders from before rates were stored).
 */
export function orderVat(order: { subtotalOre: number; shippingOre: number; discountOre: number; items?: VatLine[] }): OrderVat {
  const goodsByRate = new Map<number, number>();
  for (const l of order.items ?? []) {
    const rate = l.vatRate || VAT_RATE;
    goodsByRate.set(rate, (goodsByRate.get(rate) ?? 0) + l.unitPriceOre * l.quantity);
  }
  if (goodsByRate.size === 0) goodsByRate.set(VAT_RATE, order.subtotalOre);

  const rates = [...goodsByRate.keys()].sort((a, b) => b - a);
  const goods = rates.map((r) => goodsByRate.get(r)!);
  const discounts = spread(order.discountOre, goods);
  const goodsAfter = goods.map((g, i) => g - discounts[i]);
  const shipping = spread(order.shippingOre, goodsAfter);

  const byRate = rates.map((rate, i) => {
    const grossOre = goodsAfter[i] + shipping[i];
    const vatOre = vatOf(grossOre, rate);
    return { rate, grossOre, netOre: grossOre - vatOre, vatOre };
  });
  const goodsOre = order.subtotalOre - order.discountOre;
  const salesOre = goodsOre + order.shippingOre;
  const vatOre = byRate.reduce((a, p) => a + p.vatOre, 0);
  return { goodsOre, shippingOre: order.shippingOre, salesOre, netOre: salesOre - vatOre, vatOre, byRate };
}
