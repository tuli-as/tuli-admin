import type { Product } from "@/types/product";
import type { ShopLook } from "@/lib/tenant/types";

/**
 * What a product card shows. Cards are client components, so everything passed to them is
 * sent to the browser; full products (descriptions, ingredients …) made the shop page ~1 MB.
 */
export interface CardProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  inStock: boolean;
  hasVariants: boolean;
  bestseller: boolean;
  vatRate: number;
  /** The shop shows colours (ShopLook.colours): its colour, dark colour and sticker */
  stage?: { color: string; ink: string; badge: string[] };
  /** The shop sells from the card (ShopLook.buyOnCard): its sizes, and those «På forespørsel» */
  sizes?: { id: string; name: string; price: number; inStock: boolean }[];
  onRequest?: string[];
}

export function toCardProduct(p: Product, look?: ShopLook): CardProduct {
  return {
    ...(look?.colours ? { stage: { color: p.color, ink: p.inkColor, badge: p.badge } } : {}),
    ...(look?.buyOnCard ? { sizes: p.variants.map((v) => ({ id: v.id, name: v.name, price: v.price, inStock: v.inStock })), onRequest: p.onRequest } : {}),
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    image: p.images[0] ?? "",
    inStock: p.inStock,
    hasVariants: p.variants.length > 0,
    bestseller: p.bestseller,
    vatRate: p.vatRate,
  };
}

/** A product in the shop listing: card fields plus what filtering needs (sent to the browser) */
export interface ShopItem extends CardProduct {
  category: string;
  categorySlug: string;
  brandSlug: string;
  shortDescription: string;
}

export function toShopItem(p: Product, look?: ShopLook): ShopItem {
  return {
    ...toCardProduct(p, look),
    category: p.category,
    categorySlug: p.categorySlug,
    brandSlug: p.brandSlug,
    // Only used for search; keep it short
    shortDescription: p.shortDescription.slice(0, 160),
  };
}
