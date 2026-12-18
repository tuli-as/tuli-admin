"use client";

import { useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ShopParams } from "../shared/filter";

interface ShopToolbarProps {
  brands: { slug: string; name: string }[];
  /** Hide the brand filter (on brand pages) */
  showBrandFilter?: boolean;
  /** Only when some products are bestsellers, so the filter never shows an empty list */
  showBestsellerFilter?: boolean;
  resultCount: number;
  params: ShopParams;
  onChange: (key: keyof ShopParams, value: string | null) => void;
}

const SORT_OPTIONS = [
  { value: "", label: "Nyeste" },
  { value: "price-asc", label: "Pris: lav til høy" },
  { value: "price-desc", label: "Pris: høy til lav" },
  { value: "name-asc", label: "Navn: A–Å" },
];

const selectClass =
  "h-10 appearance-none rounded-full border bg-card pl-4 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

/** Search, brand, bestsellers, availability and sort. Filtering happens at once in the browser; the URL is kept in step. */
export default function ShopToolbar({
  brands,
  showBrandFilter = true,
  showBestsellerFilter = false,
  resultCount,
  params,
  onChange,
}: ShopToolbarProps) {
  const [query, setQuery] = useState(params.q ?? "");
  const update = onChange;
  const inStockOnly = params.tilgjengelig === "true";
  const bestsellersOnly = params.bestselger === "true";

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <form
        role="search"
        className="relative lg:w-80"
        onSubmit={(e) => {
          e.preventDefault();
          update("q", query.trim() || null);
        }}
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            // Results update while typing
            setQuery(e.target.value);
            update("q", e.target.value.trim() || null);
          }}
          placeholder="Søk etter produkt eller merke"
          aria-label="Søk i nettbutikken"
          className="h-10 w-full rounded-full border bg-card pl-10 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Tøm søk"
            onClick={() => {
              setQuery("");
              update("q", null);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
        {showBrandFilter && (
          <div className="relative">
            <select
              aria-label="Filtrer på merke"
              value={params.merke ?? ""}
              onChange={(e) => update("merke", e.target.value || null)}
              className={selectClass}
            >
              <option value="">Alle merker</option>
              {brands.map((brand) => (
                <option key={brand.slug} value={brand.slug}>
                  {brand.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          </div>
        )}

        {(showBestsellerFilter || bestsellersOnly) && (
          <button
            type="button"
            aria-pressed={bestsellersOnly}
            onClick={() =>
              update("bestselger", bestsellersOnly ? null : "true")
            }
            className={cn(
              "h-10 rounded-full border px-4 text-sm transition-colors",
              bestsellersOnly
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:bg-secondary",
            )}
          >
            Bestselgere
          </button>
        )}

        <button
          type="button"
          aria-pressed={inStockOnly}
          onClick={() => update("tilgjengelig", inStockOnly ? null : "true")}
          className={cn(
            "h-10 rounded-full border px-4 text-sm transition-colors",
            inStockOnly
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-card hover:bg-secondary",
          )}
        >
          På lager
        </button>

        <div className="relative">
          <select
            aria-label="Sorter"
            value={params.sort ?? ""}
            onChange={(e) => update("sort", e.target.value || null)}
            className={selectClass}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>

        <p
          className="w-full text-sm text-muted-foreground lg:w-auto lg:pl-2"
          aria-live="polite"
        >
          {resultCount} {resultCount === 1 ? "produkt" : "produkter"}
        </p>
      </div>
    </div>
  );
}
