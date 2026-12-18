"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import ProductCard from "@/components/product/ProductCard";
import ShopNav from "./ShopNav";
import ShopToolbar from "./ShopToolbar";
import { SHOP_PAGE_SIZE, filterProducts, shopGroups, type ShopParams } from "../shared/filter";
import type { ShopItem } from "../shared/product-card";

interface Props {
  /** Free shipping over this amount (kr), from the business; null = none */
  freeShippingThreshold: number | null;
  items: ShopItem[];
  categories: { slug: string; name: string; parentCategory: string }[];
  brands: { slug: string; name: string }[];
  /** Filters from the URL when the page was loaded */
  initialParams: ShopParams;
  eyebrow: string;
  /** Fixed title (category and brand pages); /produkter derives it from the group or search */
  title?: string;
  description?: string;
  activeCategory?: string;
  /** Category pages: the group the category belongs to (shown as active, not filtered on) */
  fixedGroup?: string;
  showBrandFilter?: boolean;
  /** /produkter: Alle/Ansikt/Kropp/Makeup filter in place */
  groupsInPlace?: boolean;
  emptyResetHref: string;
  /** Small print under the products (ShopLook.fine) */
  fine?: string;
  /** No search, filters or sorting (ShopLook.noFilters) */
  noFilters?: boolean;
}

/**
 * The shop listing. The server renders the first view for the URL; after that every filter,
 * sort, search and "Vis flere" runs here in the browser – no round trip – and the URL is
 * updated so results can still be shared and bookmarked.
 */
export default function ShopBrowser({
  freeShippingThreshold,
  items,
  categories,
  brands,
  initialParams,
  eyebrow,
  title,
  description,
  activeCategory,
  fixedGroup,
  showBrandFilter,
  groupsInPlace,
  emptyResetHref,
  fine,
  noFilters = false,
}: Props) {
  const [params, setParams] = useState<ShopParams>(initialParams);

  const update = (key: keyof ShopParams, value: string | null) => {
    const next: ShopParams = { ...params, [key]: value ?? undefined };
    // A new filter starts from the top of the list again
    if (key !== "antall") delete next.antall;
    setParams(next);
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) query.set(k, v);
    const qs = query.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  const products = useMemo(() => filterProducts(items, params, categories), [items, params, categories]);
  const limit = Math.max(SHOP_PAGE_SIZE, Math.floor(Number(params.antall)) || SHOP_PAGE_SIZE);
  const visible = products.slice(0, limit);

  const group = shopGroups(categories).find((g) => g.slug === (fixedGroup ?? params.gruppe));
  const query = params.q?.trim();
  const heading = title ?? (query ? `Søk: «${query}»` : group ? group.name : "Nettbutikk");

  return (
    <div className="container mx-auto px-4 pt-10 pb-16 md:pt-14 md:pb-24">
      <header className="mb-8 md:mb-10">
        <p className="over text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">
          {!title && group ? "Nettbutikk" : eyebrow}
        </p>
        <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight text-balance">{heading}</h1>
        <p className="mt-4 max-w-2xl text-foreground/75 leading-relaxed">
          {description ?? (freeShippingThreshold != null ? `Gratis frakt over ${freeShippingThreshold} kr.` : "")}
        </p>
      </header>

      {/* The groups, search, filters and sorting; none with ShopLook.noFilters (Ryan 2026-11-26) */}
      {!noFilters && (
        <>
      <div className="mb-6 md:mb-8">
        <ShopNav
          categories={categories}
          activeGroup={group}
          activeCategory={activeCategory}
          onGroupChange={groupsInPlace ? (slug) => update("gruppe", slug) : undefined}
        />
      </div>

      <div className="mb-8">
        <ShopToolbar
          brands={brands}
          showBrandFilter={showBrandFilter}
          showBestsellerFilter={items.some((i) => i.bestseller)}
          resultCount={products.length}
          params={params}
          onChange={update}
        />
      </div>
        </>
      )}

      {products.length > 0 && (
        // Cards that sell with their sizes are bigger: three across at most (Ryan 2026-11-26)
        <ul className={visible[0]?.sizes ? "grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8" : "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-6 xl:grid-cols-4"}>
          {visible.map((product, i) => (
            <li key={product.id}>
              <ProductCard product={product} priority={i < 4} />
            </li>
          ))}
        </ul>
      )}
      {fine && <p className="mt-10 text-sm text-foreground/60">{fine}</p>}
      {products.length > limit && (
        <div className="mt-10 flex flex-col items-center gap-2">
          <p className="text-sm text-foreground/65">
            Viser {limit} av {products.length} produkter
          </p>
          <button
            type="button"
            onClick={() => update("antall", String(limit + SHOP_PAGE_SIZE))}
            className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-6 text-sm font-medium transition-colors hover:bg-secondary"
          >
            Vis flere produkter
          </button>
        </div>
      )}
      {products.length === 0 && (
        <div className="rounded-2xl border bg-card px-6 py-16 text-center">
          <p className="font-serif text-2xl mb-2">Ingen produkter funnet</p>
          <p className="text-foreground/70 mb-6">Prøv et annet søk eller fjern noen av filtrene.</p>
          <Link href={emptyResetHref} className="text-sm font-semibold uppercase tracking-[0.12em] text-primary hover:underline underline-offset-4">
            Vis alle produkter
          </Link>
        </div>
      )}
    </div>
  );
}
