import ShopBrowser from "./ShopBrowser";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite } from "@/lib/tenant/context";
import { toShopItem } from "../shared/product-card";
import type { ShopParams } from "../shared/filter";
import type { Brand, Category, Product } from "@/types/product";

interface ShopListingProps {
  eyebrow: string;
  /** Fixed title; leave out on /produkter (follows the group or search) */
  title?: string;
  description?: string;
  /** Every product the page covers; filtering happens in ShopBrowser */
  products: Product[];
  categories: Category[];
  brands: Brand[];
  params: ShopParams;
  activeCategory?: string;
  /** Category pages: the group the category belongs to (shown as active, not filtered on) */
  fixedGroup?: string;
  showBrandFilter?: boolean;
  groupsInPlace?: boolean;
  /** Shown when filters leave no products */
  emptyResetHref: string;
}

/** Page body shared by the shop, category and brand pages: sends slim product data to the browser. */
export default async function ShopListing({ products, categories, brands, params, ...rest }: ShopListingProps) {
  const [{ FREE_SHIPPING_THRESHOLD }, site] = await Promise.all([siteConstants(), getSite()]);
  // How the business shows its products (Ryan 2026-11-26)
  const look = site.shopLook;
  return (
    <ShopBrowser
      {...rest}
      fine={look?.fine}
      noFilters={Boolean(look?.noFilters)}
      eyebrow={look?.eyebrow || rest.eyebrow}
      freeShippingThreshold={FREE_SHIPPING_THRESHOLD}
      items={products.map((p) => toShopItem(p, look))}
      categories={categories.map((c) => ({ slug: c.slug, name: c.name, parentCategory: c.parentCategory ?? "" }))}
      brands={brands.map((b) => ({ slug: b.slug, name: b.name }))}
      initialParams={params}
    />
  );
}
