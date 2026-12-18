"use server";

import { cleanCartInput, startCheckout as startCheckoutFor, type CheckoutOptions as SharedCheckoutOptions, type CheckoutResult as SharedCheckoutResult } from "../../../api/checkout";
import { hasDatabase } from "@/db";
import { getCustomer } from "@/lib/auth/customer";
import { priceCart, type CartLineInput, type PricedCart } from "../../../api/orders";
import { getGiftCardByCode, unusableReason } from "@/plugins/giftCards/api";
import { checkDiscount } from "@/plugins/discountCodes/api/discounts";
import { type AppliedDiscount } from "@/plugins/discountCodes/shared/discount-amount";
import { type PickupPoint } from "../../../shared/pickup-point";
import { findPickupPoints, hasProfraktKey, shippingProduct } from "../../../api/shipping";
import { bonusForCustomer, getBonusSettings } from "@/plugins/club/api/bonus";
import { type BonusSettings } from "@/plugins/club/shared/bonus-rules";
import { getTenant, hasModule } from "@/lib/tenant/context";

const cleanInput = cleanCartInput;

/** Current names, prices and stock for the cart in the browser */
export async function refreshCart(lines: CartLineInput[]): Promise<PricedCart | null> {
  if (!hasDatabase()) return null;
  return priceCart(cleanInput(lines));
}

export type GiftCardCheck = { code: string; balanceOre: number } | { error: string };

/** For the cart: is the code valid, and what is left on it */
export async function checkGiftCard(code: string): Promise<GiftCardCheck> {
  if (!hasDatabase() || !(await hasModule("giftCards"))) return { error: "Gavekort kan ikke brukes akkurat nå." };
  const card = await getGiftCardByCode(String(code).slice(0, 40));
  const reason = unusableReason(card);
  if (reason || !card) return { error: reason ?? "Fant ikke gavekortet." };
  return { code: card.code, balanceOre: card.balanceOre };
}

export type PickupPointSearch = { points: PickupPoint[] } | { unavailable: true } | { error: string };

/** Pickup points near a postcode, for the customer to choose from in the cart */
export async function searchPickupPoints(postcode: string): Promise<PickupPointSearch> {
  const code = String(postcode).trim();
  if (!/^\d{4}$/.test(code)) return { error: "Skriv inn et postnummer med fire siffer." };
  if (!(await hasProfraktKey()) || !(await shippingProduct())) return { unavailable: true };
  try {
    const points = await findPickupPoints(code);
    if (!points) return { unavailable: true };
    if (points.length === 0) return { error: "Fant ingen hentesteder for det postnummeret." };
    return { points };
  } catch (error) {
    console.error("[checkout] pickup point search failed", { postcode: code, error: String(error) });
    return { error: "Fikk ikke hentet hentesteder akkurat nå. Du kan gå videre, så sender vi til det nærmeste." };
  }
}

export type DiscountCheck = { discount: AppliedDiscount } | { error: string };

/** For the cart: is the code valid for these items and this customer? */
export async function checkDiscountCode(code: string, lines: CartLineInput[]): Promise<DiscountCheck> {
  if (!hasDatabase() || !(await hasModule("discountCodes"))) return { error: "Rabattkoder kan ikke brukes akkurat nå." };
  const cart = await priceCart(cleanInput(lines));
  return checkDiscount(String(code), cart.subtotalOre, await getCustomer());
}

export interface CartBonus {
  settings: BonusSettings;
  loggedIn: boolean;
  member: boolean;
  balanceOre: number;
}

/** For the cart: the bonus rules, and the customer's balance when logged in. null when bonus is off */
export async function getCartBonus(): Promise<CartBonus | null> {
  if (!hasDatabase() || !(await hasModule("club"))) return null;
  const customer = await getCustomer();
  if (!customer) {
    const settings = await getBonusSettings();
    return settings.enabled ? { settings, loggedIn: false, member: false, balanceOre: 0 } : null;
  }
  const bonus = await bonusForCustomer(customer.id);
  return bonus.settings.enabled ? { ...bonus, loggedIn: true } : null;
}

// Types as aliases: a type re-export (export type { … }) is compiled as a value in a "use server" file
export type CheckoutResult = SharedCheckoutResult;
export type CheckoutOptions = SharedCheckoutOptions;

export async function startCheckout(lines: CartLineInput[], options: CheckoutOptions = {}): Promise<CheckoutResult> {
  // No chosen pickup point where the business has switched the choice off (Admin → Frakt)
  if ((await getTenant()).settings.shipping.pickupChoice === false) options = { ...options, pickupPoint: null };
  return startCheckoutFor(lines, options);
}
