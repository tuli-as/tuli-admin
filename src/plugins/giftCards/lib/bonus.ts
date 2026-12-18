// Gift card campaign (Admin → Kampanjer, kind "giftcard"): the buyer gets a bonus card worth
// bonusOre for every full bonusStepOre bought, e.g. 100 kr per 1 000 kr. Shared by the buy form
// (preview) and the server (checkout), so both agree on the bonus.

import { formatPrice } from "@/lib/utils";

export interface GiftCardBonusRule {
  campaignId: number;
  bonusOre: number;
  stepOre: number;
  /** Last day of the campaign (YYYY-MM-DD), empty = no end date */
  endsOn: string;
}

/** 2 500 kr with 100 kr per 1 000 kr → 200 kr */
export function giftCardBonusOre(amountOre: number, rule: Pick<GiftCardBonusRule, "bonusOre" | "stepOre"> | null): number {
  if (!rule || rule.bonusOre <= 0 || rule.stepOre <= 0 || amountOre <= 0) return 0;
  return Math.floor(amountOre / rule.stepOre) * rule.bonusOre;
}

/** "100 kr for hver 1 000 kr" */
export function giftCardBonusText(rule: Pick<GiftCardBonusRule, "bonusOre" | "stepOre">): string {
  return `${formatPrice(rule.bonusOre / 100)} for hver ${formatPrice(rule.stepOre / 100)}`;
}
