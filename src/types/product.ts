export interface ProductVariant {
  id: string;
  name: string; // e.g. "50ml", "100ml"
  price: number;
  compareAtPrice?: number;
  inStock: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  shortDescription: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  category: string;
  categorySlug: string;
  parentCategory: string; // "Ansikt" or "Kropp"
  brand: string;
  brandSlug: string;
  ingredients: string;
  howToUse: string;
  variants: ProductVariant[];
  inStock: boolean;
  featured: boolean;
  /** Shown with a "Bestseller" badge and under the Bestselgere filter */
  bestseller: boolean;
  /** MVA in percent: 25, or 15 for food such as dietary supplements */
  vatRate: number;
  seoTitle: string;
  seoDescription: string;
  createdAt: Date;
  updatedAt: Date;
  // How it is shown (Ryan 2026-11-26, a customer's for everyone): empty = not shown
  /** A short line under the name, such as «Kraftig og aromatisk.» */
  tagline: string;
  /** A sticker on the picture, one line each, such as ["Mild", "allsidig"] */
  badge: string[];
  /** Pairs by the name, such as «Smak: Mild og allsidig» */
  facts: { label: string; value: string }[];
  /** Its colour behind the picture, and its dark colour (the sticker, the buttons); used when the shop shows colours */
  color: string;
  inkColor: string;
  /** Sizes without a price yet: shown as «På forespørsel», cannot be bought */
  onRequest: string[];
  /** The order the business chose (lowest first) */
  position: number;
  /** In the showcase on the home page (Produktutstilling) */
  showcase: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  parentCategory?: string; // "Ansikt" or "Kropp" — empty for top-level
  order: number;
}

export interface Brand {
  id: string;
  slug: string;
  name: string;
  description: string;
  logo: string;
}
