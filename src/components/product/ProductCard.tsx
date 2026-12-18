"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Sticker from "./Sticker";
import { Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/utils";
import type { CardProduct } from "@/plugins/shop/shared/product-card";
import { track } from "@/lib/analytics";
import { countProductEvent } from "@/plugins/shop/shared/product-stats";

interface ProductCardProps {
  product: CardProduct;
  /** Load the image eagerly (first row of a grid) */
  priority?: boolean;
}

export default function ProductCard({ product, priority = false }: ProductCardProps) {
  // Sold from the card, with its sizes (ShopLook.buyOnCard, Ryan 2026-11-26)
  if (product.sizes) return <BuyCard product={product} priority={priority} />;
  return <LinkCard product={product} priority={priority} />;
}

function LinkCard({ product, priority = false }: ProductCardProps) {
  const addItem = useCart((state) => state.addItem);
  const hasVariants = product.hasVariants;
  const stage = product.stage;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: product.image,
      price: product.price,
      quantity: 1,
      vatRate: product.vatRate,
    });
    toast.success(`${product.name} er lagt i handlekurven`);
    countProductEvent("cart", product.id);
    track("add_to_cart", {
      value: product.price,
      items: [{ item_id: product.id, item_name: product.name, item_brand: product.brand, price: product.price, quantity: 1 }],
    });
  };

  const hasDiscount = !!product.compareAtPrice && product.compareAtPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round(((product.compareAtPrice! - product.price) / product.compareAtPrice!) * 100)
    : 0;

  return (
    <Link
      href={`/produkter/${product.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-square overflow-hidden bg-white" style={stage ? { background: stage.color } : undefined}>
        {stage && <Sticker lines={stage.badge} color={stage.color} ink={stage.ink} className="right-2 top-2 w-24 text-base" />}
        {product.image ? (
          <Image
            src={product.image}
            alt={product.name}
            fill
            priority={priority}
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 48vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <ShoppingBag className="h-10 w-10" aria-hidden />
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {hasDiscount && (
            <span className="rounded-full bg-[#7A4A42] px-2.5 py-1 text-xs font-semibold text-white">
              −{discountPercent} %
            </span>
          )}
          {product.bestseller && product.inStock && (
            <span className="rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground">Bestselger</span>
          )}
          {!product.inStock && (
            <span className="rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium">Utsolgt</span>
          )}
        </div>

        {/* Quick add – products with variants need the product page to pick one */}
        {product.inStock && !hasVariants && (
          <button
            type="button"
            onClick={handleAddToCart}
            aria-label={`Legg ${product.name} i handlekurven`}
            className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-all hover:scale-105 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        {product.brand && (
          <p className="mb-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{product.brand}</p>
        )}
        <h3 className="text-sm font-medium leading-snug md:text-[15px]">{product.name}</h3>
        <div className="mt-auto flex items-baseline gap-2 pt-3">
          <span className="font-semibold tabular-nums">
            {hasVariants && <span className="font-normal text-muted-foreground">fra </span>}
            {formatPrice(product.price)}
          </span>
          {hasDiscount && (
            <span className="text-sm text-muted-foreground line-through tabular-nums">
              {formatPrice(product.compareAtPrice!)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

/**
 * A card that sells from the shop (a customer's, Ryan 2026-11-26): the picture on its colour with its
 * sticker, the name, its sizes with prices («Utsolgt», «På forespørsel»), and «Legg i handlekurv» with a
 * choice of size when there is more than one.
 */
function BuyCard({ product, priority = false }: ProductCardProps) {
  const addItem = useCart((state) => state.addItem);
  const sizes = product.sizes ?? [];
  const buyable = sizes.filter((s) => s.inStock);
  const [sizeId, setSizeId] = useState(buyable[0]?.id ?? "");
  const stage = product.stage;
  // A product without sizes is bought as it is
  const canBuy = sizes.length ? buyable.length > 0 : product.inStock;

  const add = () => {
    const size = buyable.find((s) => s.id === sizeId) ?? buyable[0];
    const price = size?.price ?? product.price;
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      productImage: product.image,
      variantId: size?.id,
      variantName: size?.name,
      price,
      quantity: 1,
      vatRate: product.vatRate,
    });
    toast.success(`${product.name} er lagt i handlekurven`);
    countProductEvent("cart", product.id);
    track("add_to_cart", { value: price, items: [{ item_id: product.id, item_name: product.name, item_variant: size?.name, price, quantity: 1 }] });
  };

  return (
    <article className="kort relative flex h-full flex-col rounded-3xl border bg-card p-3 shadow-sm">
      {stage && <Sticker lines={stage.badge} color={stage.color} ink={stage.ink} className="-right-3 -top-3 w-24 text-[17px] md:w-28 md:text-lg" />}
      <Link href={`/produkter/${product.slug}`} tabIndex={-1} aria-hidden className="kort relative block aspect-square overflow-hidden rounded-2xl bg-white" style={stage ? { background: stage.color } : undefined}>
        {product.image ? (
          <Image src={product.image} alt="" fill priority={priority} sizes="(min-width: 1024px) 30vw, (min-width: 640px) 44vw, 88vw" className="object-cover transition-transform duration-500 hover:scale-[1.03]" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-muted-foreground">
            <ShoppingBag className="h-10 w-10" aria-hidden />
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
        <h3 className="font-serif text-2xl leading-tight">
          <Link href={`/produkter/${product.slug}`} className="hover:underline underline-offset-4">
            {product.name}
          </Link>
        </h3>
        <dl className="mt-3 divide-y border-y text-sm">
          {sizes.map((s) => (
            <div key={s.id} className="flex justify-between gap-3 py-2">
              <dt className="text-foreground/70">{s.name}</dt>
              <dd className="font-semibold tabular-nums">{s.inStock ? formatPrice(s.price) : "Utsolgt"}</dd>
            </div>
          ))}
          {(product.onRequest ?? []).map((name) => (
            <div key={name} className="flex justify-between gap-3 py-2">
              <dt className="text-foreground/70">{name}</dt>
              <dd className="text-foreground/70">På forespørsel</dd>
            </div>
          ))}
          {!sizes.length && (
            <div className="flex justify-between gap-3 py-2">
              <dt className="sr-only">Pris</dt>
              <dd className="ml-auto font-semibold tabular-nums">{product.inStock ? formatPrice(product.price) : "Utsolgt"}</dd>
            </div>
          )}
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          {buyable.length > 1 && (
            <select value={sizeId} onChange={(e) => setSizeId(e.target.value)} aria-label={`Størrelse for ${product.name}`} className="h-10 rounded-full border bg-background px-3 text-sm">
              {buyable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={add}
            disabled={!canBuy}
            data-slot="button"
            className="inline-flex h-10 items-center rounded-full px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: stage?.ink ?? "var(--primary)" }}
          >
            {canBuy ? "Legg i handlekurv" : sizes.length ? "Utsolgt" : "Ikke i nettbutikken ennå"}
          </button>
        </div>
      </div>
    </article>
  );
}
