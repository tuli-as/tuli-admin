// Shared by the cart (preview) and the server (checkout), so both agree on the amount.

/** What the cart needs to know about a code that has been accepted */
export interface AppliedDiscount {
  code: string;
  percentOff: number | null;
  amountOffOre: number | null;
  minSubtotalOre: number;
}

/** The discount on the items (never on shipping, never more than the items) */
export function discountAmountFor(d: AppliedDiscount, subtotalOre: number): number {
  if (subtotalOre < d.minSubtotalOre) return 0;
  const amount = d.percentOff ? Math.round((subtotalOre * d.percentOff) / 100) : (d.amountOffOre ?? 0);
  return Math.max(0, Math.min(amount, subtotalOre));
}

/** "10 %" or "100 kr" */
export function discountLabel(d: Pick<AppliedDiscount, "percentOff" | "amountOffOre">): string {
  return d.percentOff ? `${d.percentOff} %` : `${Math.round((d.amountOffOre ?? 0) / 100)} kr`;
}
