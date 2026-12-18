import { STRIPE_MINIMUM_ORE } from "@/plugins/giftCards/shared";

// The bonus rules, shared by the cart (preview) and the server (checkout), so both agree.
//
// Members earn bonus on what they buy online: so many kroner per 1000 kr of goods, after
// discount codes and bonus used, never on shipping or gift cards. It is credited when the order
// is shipped, and taken back if the order is cancelled. Using bonus is a discount on the goods,
// so it lowers the MVA base like a discount code. The business sets the numbers in Admin → Bonus.

export interface BonusCampaign {
  /** Earn this many times as much, e.g. 2 for double bonus */
  multiplier: number;
  /** First and last day, YYYY-MM-DD in Norway */
  from: string;
  to: string;
}

export interface BonusSettings {
  enabled: boolean;
  /** Kroner earned per 1000 kr of goods, counted for every krone (50 = 5 %) */
  perThousandKr: number;
  /** The balance must be at least this before it can be used, kr */
  minUseKr: number;
  /** Most of the goods (after a discount code) that can be paid with bonus, % */
  maxSharePercent: number;
  /** Unused bonus expires after this many months without a purchase; 0 = never */
  expiryMonths: number;
  campaign: BonusCampaign | null;
}

export const DEFAULT_BONUS_SETTINGS: BonusSettings = {
  enabled: false,
  perThousandKr: 50,
  minUseKr: 100,
  maxSharePercent: 50,
  expiryMonths: 12,
  campaign: null,
};

/** A date as YYYY-MM-DD in Norway */
export const osloDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(date);

/** The campaign multiplier on a given day, 1 outside a campaign */
export function earnMultiplier(settings: BonusSettings, date = new Date()): number {
  const c = settings.campaign;
  if (!c || c.multiplier <= 1) return 1;
  const day = osloDate(date);
  return day >= c.from && day <= c.to ? c.multiplier : 1;
}

/** Bonus for goods worth `goodsOre` (after discounts), in whole kroner */
export function bonusEarnedFor(goodsOre: number, settings: BonusSettings, date = new Date()): number {
  if (!settings.enabled || goodsOre <= 0) return 0;
  const kr = Math.floor((goodsOre / 100) * (settings.perThousandKr / 1000) * earnMultiplier(settings, date));
  return Math.max(0, kr) * 100;
}

/**
 * How much of a balance can go to a cart, in whole kroner. It covers goods only (like discount
 * codes), at most the share the business allows, and leaves Stripe's minimum to pay.
 */
export function bonusUsableFor(
  balanceOre: number,
  settings: BonusSettings,
  cart: { subtotalOre: number; discountOre: number; shippingOre: number }
): number {
  if (!settings.enabled || balanceOre <= 0 || balanceOre < settings.minUseKr * 100) return 0;
  const goods = cart.subtotalOre - cart.discountOre;
  const max = Math.min(Math.floor((goods * settings.maxSharePercent) / 100), goods + cart.shippingOre - STRIPE_MINIMUM_ORE, goods);
  return Math.max(0, Math.floor(Math.min(balanceOre, max) / 100) * 100);
}

const number = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 1 });

/** "50 kr per 1000 kr (5 %)" */
export const earnRateLabel = (settings: BonusSettings) =>
  `${number.format(settings.perThousandKr)} kr per 1000 kr (${number.format(settings.perThousandKr / 10)} %)`;

/** The rules in plain words, for the club page and the account page */
export function bonusRulesText(settings: BonusSettings): string[] {
  const lines = [
    `Du får ${earnRateLabel(settings)} du handler for i nettbutikken, regnet av varene etter rabatt. Frakt og gavekort gir ikke bonus.`,
    "Bonusen kommer på kontoen din når pakken er sendt. Blir ordren kansellert, trekkes bonusen tilbake.",
    `Du kan bruke bonusen i handlekurven${settings.minUseKr > 0 ? ` når du har minst ${number.format(settings.minUseKr)} kr` : ""}${
      settings.maxSharePercent < 100 ? `, på opptil ${number.format(settings.maxSharePercent)} % av varene` : ""
    }.`,
  ];
  if (settings.expiryMonths > 0) lines.push(`Ubrukt bonus utløper etter ${settings.expiryMonths} måneder uten kjøp.`);
  lines.push("Bonusen er personlig, kan ikke byttes i kontanter og gjelder bare så lenge du er medlem.");
  return lines;
}
