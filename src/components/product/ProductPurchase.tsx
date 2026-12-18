"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/useCart";
import { cn, formatPrice } from "@/lib/utils";
import type { Product } from "@/types/product";
import { track } from "@/lib/analytics";
import { countProductEvent } from "@/plugins/shop/shared/product-stats";

/** Price, variant picker, quantity and add-to-cart for the product page. */
export default function ProductPurchase({ product, compact = false }: { product: Product; /** The sizes and prices are listed above it (ShopLook.buyOnCard): only a size picker when there are several, and the button */ compact?: boolean }) {
  const variants = product.variants;
  // Preselect the first variant that is in stock
  const [variantId, setVariantId] = useState(
    () => (variants.find((v) => v.inStock) ?? variants[0])?.id
  );
  const [quantity, setQuantity] = useState(1);
  const addItem = useCart((state) => state.addItem);

  const variant = variants.find((v) => v.id === variantId);
  const price = variant?.price ?? product.price;
  const compareAt = variant ? variant.compareAtPrice : product.compareAtPrice;
  const inStock = variant?.inStock ?? product.inStock;
  const hasDiscount = !!compareAt && compareAt > price;

  // The product was seen: anonymous count for everyone, Google Analytics only with consent
  useEffect(() => {
    countProductEvent("view", product.id);
    track("view_item", {
      value: product.price,
      items: [{ item_id: product.id, item_name: product.name, item_brand: product.brand, item_category: product.category, price: product.price, quantity: 1 }],
    });
  }, [product.id, product.slug, product.name, product.brand, product.category, product.price]);

  const handleAdd = () => {
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: product.images[0] || "",
      variantId: variant?.id,
      variantName: variant?.name,
      price,
      quantity,
      vatRate: product.vatRate,
    });
    toast.success(`${product.name}${variant ? ` (${variant.name})` : ""} er lagt i handlekurven`);
    countProductEvent("cart", product.id);
    track("add_to_cart", {
      value: price * quantity,
      items: [
        { item_id: product.id, item_name: product.name, item_brand: product.brand, item_category: product.category, item_variant: variant?.name, price, quantity },
      ],
    });
    setQuantity(1);
  };

  return (
    <div className="space-y-6">
      {!compact && (
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-serif text-4xl tabular-nums">{formatPrice(price)}</span>
        {hasDiscount && (
          <>
            <span className="text-lg text-muted-foreground line-through tabular-nums">{formatPrice(compareAt!)}</span>
            <span className="rounded-full bg-[#7A4A42] px-2.5 py-1 text-xs font-semibold text-white">
              Spar {formatPrice(compareAt! - price)}
            </span>
          </>
        )}
      </div>
      )}
      {variants.length > (compact ? 1 : 0) && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">
            Velg variant{variant && <span className="font-normal text-muted-foreground">: {variant.name}</span>}
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => (
              <label
                key={v.id}
                className={cn(
                  "cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  v.id === variantId ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary",
                  !v.inStock && "text-muted-foreground line-through"
                )}
              >
                <input
                  type="radio"
                  name="variant"
                  value={v.id}
                  checked={v.id === variantId}
                  onChange={() => setVariantId(v.id)}
                  className="sr-only"
                />
                {v.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* The button goes under the quantity when the row is too narrow for both (small phones) */}
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="flex items-center rounded-full border bg-card">
          <button
            type="button"
            aria-label="Færre"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="flex h-12 w-11 items-center justify-center rounded-l-full hover:bg-secondary disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-medium tabular-nums" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Flere"
            onClick={() => setQuantity((q) => q + 1)}
            className="flex h-12 w-11 items-center justify-center rounded-r-full hover:bg-secondary"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <Button
          size="lg"
          onClick={handleAdd}
          disabled={!inStock}
          className="h-12 flex-1 basis-48 rounded-full tracking-wider uppercase text-sm"
        >
          <ShoppingBag className="mr-2 h-4 w-4" />
          {inStock ? "Legg i handlekurv" : "Utsolgt"}
        </Button>
      </div>
    </div>
  );
}
