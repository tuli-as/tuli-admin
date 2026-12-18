// Shared by the cart (preview) and the server (checkout), so both agree on the amount.

/** Stripe's smallest card payment in NOK; a gift card can cover everything but this */
export const STRIPE_MINIMUM_ORE = 300;

/**
 * How much of a gift card balance goes to a cart. It covers the items (Stripe discounts do
 * not apply to shipping), and leaves at least Stripe's minimum to pay by card.
 */
export function giftCardAmountFor(balanceOre: number, cart: { subtotalOre: number; shippingOre: number }): number {
  const max = Math.min(cart.subtotalOre, cart.subtotalOre + cart.shippingOre - STRIPE_MINIMUM_ORE);
  return Math.max(0, Math.min(balanceOre, max));
}
