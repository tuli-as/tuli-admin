export interface CartItem {
  productId: string;
  productName: string;
  productSlug: string;
  productImage: string;
  variantId?: string;
  variantName?: string;
  /** NOK incl. VAT, as last shown; the server always recalculates at checkout */
  price: number;
  quantity: number;
  /** Units available, when the shop tracks stock for this product */
  maxQuantity?: number | null;
  /** MVA in percent, for the MVA line in the cart (25 when missing) */
  vatRate?: number;
}
