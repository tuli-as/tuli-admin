import type { Category } from "@/types/product";

// Product filtering/sorting shared by /produkter, /kategorier/[slug] and /merker/[slug]. Runs on
// the server for the first view and in the browser when the visitor changes filters.

type CategoryRef = Pick<Category, "slug" | "parentCategory">;

/** The fields filtering and sorting need (full products and the slim shop items both have them) */
export interface Filterable {
  name: string;
  brand: string;
  category: string;
  shortDescription?: string;
  categorySlug: string;
  brandSlug: string;
  inStock: boolean;
  price: number;
  bestseller?: boolean;
}

export interface ShopParams {
  q?: string;
  merke?: string;
  gruppe?: string;
  sort?: string;
  tilgjengelig?: string;
  /** "true": only bestsellers */
  bestselger?: string;
  /** How many products to show (the "Vis flere" button raises it) */
  antall?: string;
}

/** Products shown at first; more are added with "Vis flere" */
export const SHOP_PAGE_SIZE = 36;

/**
 * The tabs in the shop navigation: Ansikt and Kropp hold sub-categories; every category without
 * a parent (Makeup, Kosttilskudd …) is a tab of its own, in the categories' order.
 */
export interface ShopGroup {
  slug: string;
  name: string;
  /** The parentCategory of the sub-categories; "" for a tab that is a single category */
  parent: string;
}

const NAMED_GROUPS: ShopGroup[] = [
  { slug: "ansikt", name: "Ansikt", parent: "Ansikt" },
  { slug: "kropp", name: "Kropp", parent: "Kropp" },
];

export function shopGroups(categories: (CategoryRef & { name: string })[]): ShopGroup[] {
  // Ansikt and Kropp only when there are categories in them (Ryan 2026-11-26: not for everyone)
  const named = NAMED_GROUPS.filter((g) => categories.some((c) => c.parentCategory === g.parent));
  return [...named, ...categories.filter((c) => !c.parentCategory).map((c) => ({ slug: c.slug, name: c.name, parent: "" }))];
}

export function groupForCategory(category: CategoryRef & { name: string }): ShopGroup {
  return NAMED_GROUPS.find((g) => g.parent === category.parentCategory) ?? { slug: category.slug, name: category.name, parent: "" };
}

export function categoriesInGroup<C extends CategoryRef>(categories: C[], group: ShopGroup): C[] {
  return group.parent ? categories.filter((c) => c.parentCategory === group.parent) : categories.filter((c) => c.slug === group.slug);
}

export function filterProducts<T extends Filterable>(products: T[], params: ShopParams, categories: CategoryRef[]): T[] {
  let result = products;

  const query = params.q?.trim().toLowerCase();
  if (query) {
    result = result.filter((p) =>
      [p.name, p.brand, p.category, p.shortDescription].some((field) =>
        field?.toLowerCase().includes(query)
      )
    );
  }

  if (params.gruppe) {
    const named = NAMED_GROUPS.find((g) => g.slug === params.gruppe);
    const slugs = new Set(
      named ? categoriesInGroup(categories, named).map((c) => c.slug) : categories.filter((c) => c.slug === params.gruppe).map((c) => c.slug)
    );
    result = result.filter((p) => slugs.has(p.categorySlug));
  }

  if (params.merke) result = result.filter((p) => p.brandSlug === params.merke);
  if (params.tilgjengelig === "true") result = result.filter((p) => p.inStock);
  if (params.bestselger === "true") result = result.filter((p) => p.bestseller);

  switch (params.sort) {
    case "price-asc":
      return [...result].sort((a, b) => a.price - b.price);
    case "price-desc":
      return [...result].sort((a, b) => b.price - a.price);
    case "name-asc":
      return [...result].sort((a, b) => a.name.localeCompare(b.name, "nb"));
    default:
      return result; // newest first from the catalog
  }
}
