"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Coins, Gift, Info, Loader2, Lock, Minus, Plus, ShoppingBag, Tag, Truck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/useCart";
import { useHydrated } from "@/hooks/useHydrated";
import { formatPrice } from "@/lib/utils";
import type { CartItem } from "@/types/cart";
import { checkDiscountCode, checkGiftCard, getCartBonus, refreshCart, startCheckout, type CartBonus } from "./actions";
import { bonusEarnedFor, bonusUsableFor } from "@/plugins/club/shared/bonus-rules";
import { discountAmountFor, discountLabel, type AppliedDiscount } from "@/plugins/discountCodes/shared/discount-amount";
import { giftCardAmountFor, STRIPE_MINIMUM_ORE } from "@/plugins/giftCards/shared";
import type { PricedCart } from "../../../api/orders";
import type { PickupPoint } from "../../../shared/pickup-point";
import { orderVat } from "@/lib/vat";
import { track } from "@/lib/analytics";
import PickupPointPicker, { rememberedPickupPoint } from "./PickupPointPicker";
import VippsDetails, { EMPTY_DETAILS, rememberDetails, rememberedDetails } from "./VippsDetails";
import type { CustomerDetails } from "../../../api/checkout";

const toInput = (items: CartItem[]) =>
  items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity }));

const toItems = (cart: PricedCart): CartItem[] =>
  cart.lines.map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    productName: l.name,
    productSlug: l.slug,
    productImage: l.image,
    variantName: l.variantName || undefined,
    price: l.unitPriceOre / 100,
    quantity: l.quantity,
    maxQuantity: l.maxQuantity,
    vatRate: l.vatRate,
  }));

export default function CartView({
  paymentsEnabled,
  pickupPoints,
  pickup = null,
  vipps,
  site,
  features,
  giftCardPlaceholder,
  emptyText,
}: {
  paymentsEnabled: boolean;
  pickupPoints: boolean;
  /** The customer may collect it from the business, free; its words, such as «Henting på gården» */
  pickup?: { label: string } | null;
  vipps: boolean;
  /** From the business: free shipping (null = never), shipping cost and phone */
  site: { FREE_SHIPPING_THRESHOLD: number | null; SHIPPING_COST: number; SHIPPING_SET?: boolean; PHONE: string };
  /** The business's modules: gift cards, discount codes and the club's bonus */
  features: { giftCards: boolean; discountCodes: boolean; bonus: boolean };
  /** E.g. "LINDE-XXXX-XXXX" */
  giftCardPlaceholder: string;
  /** The business's words under «Handlekurven er tom» (copy «handlekurv.tom») */
  emptyText: string;
}) {
  const { FREE_SHIPPING_THRESHOLD, SHIPPING_COST, SHIPPING_SET = true, PHONE } = site;
  const hydrated = useHydrated();
  const { items, removeItem, updateQuantity, replaceItems, totalPrice } = useCart();
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  // Which button was pressed, for the spinner
  const [provider, setProvider] = useState<"stripe" | "vipps">("stripe");
  // Vipps chosen: name, e-mail, mobile and address first (VippsDetails.tsx), then Vipps
  const [vippsStep, setVippsStep] = useState(false);
  const [details, setDetails] = useState<CustomerDetails>(EMPTY_DETAILS);
  const [pending, startTransition] = useTransition();
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftInput, setGiftInput] = useState("");
  const [giftCard, setGiftCard] = useState<{ code: string; balanceOre: number } | null>(null);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [checkingGift, startGiftCheck] = useTransition();
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountInput, setDiscountInput] = useState("");
  const [discount, setDiscount] = useState<AppliedDiscount | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [checkingDiscount, startDiscountCheck] = useTransition();
  // Only shown after hydration (see below), so reading localStorage here causes no mismatch
  const [delivery, setDelivery] = useState<"post" | "pickup">("post");
  const [pickupPoint, setPickupPoint] = useState<PickupPoint | null>(() =>
    typeof window === "undefined" ? null : rememberedPickupPoint()
  );
  const refreshed = useRef(false);
  const [bonus, setBonus] = useState<CartBonus | null>(null);
  const [useBonus, setUseBonus] = useState(false);

  // Bonus rules and the member's balance (null when bonus is switched off)
  useEffect(() => {
    if (!hydrated || !paymentsEnabled || !features.bonus) return;
    getCartBonus().then(setBonus).catch(() => {});
  }, [hydrated, paymentsEnabled, features.bonus]);

  // Once per visit: bring prices, names and stock up to date
  useEffect(() => {
    if (!hydrated || refreshed.current || items.length === 0) return;
    refreshed.current = true;
    refreshCart(toInput(items))
      .then((cart) => {
        if (!cart) return;
        replaceItems(toItems(cart));
        setNotices(cart.problems);
      })
      .catch(() => {});
  }, [hydrated, items, replaceItems]);

  const checkout = (via: "stripe" | "vipps") => {
    setError(null);
    setProvider(via);
    track("begin_checkout", {
      value: totalPrice(),
      coupon: discount?.code,
      payment_type: via === "vipps" ? "Vipps" : "Kort/Klarna",
      items: items.map((i) => ({ item_id: i.productId, item_name: i.productName, item_variant: i.variantName, price: i.price, quantity: i.quantity })),
    });
    if (via === "vipps") rememberDetails(details);
    startTransition(async () => {
      const result = await startCheckout(toInput(items), {
        ...(via === "vipps" ? { details } : {}),
        giftCardCode: giftCard?.code,
        discountCode: discount?.code,
        pickupPoint: pickupPoints && !collecting ? pickupPoint : null,
        delivery: collecting ? "pickup" : "post",
        provider: via,
        useBonus,
      }).catch(() => ({ error: "Noe gikk galt. Prøv igjen." }));
      if ("url" in result) {
        setRedirecting(true);
        window.location.assign(result.url);
        return;
      }
      if ("cart" in result && result.cart) {
        replaceItems(toItems(result.cart));
        setNotices(result.cart.problems);
      }
      setError(result.error);
    });
  };

  const applyDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    setDiscountError(null);
    startDiscountCheck(async () => {
      const result = await checkDiscountCode(discountInput, toInput(items)).catch(() => ({ error: "Noe gikk galt. Prøv igjen." }));
      if ("error" in result) setDiscountError(result.error);
      else {
        setDiscount(result.discount);
        setDiscountInput("");
      }
    });
  };

  const applyGiftCard = (e: React.FormEvent) => {
    e.preventDefault();
    setGiftError(null);
    startGiftCheck(async () => {
      const result = await checkGiftCard(giftInput).catch(() => ({ error: "Noe gikk galt. Prøv igjen." }));
      if ("error" in result) setGiftError(result.error);
      else {
        setGiftCard(result);
        setGiftInput("");
      }
    });
  };

  if (!hydrated) {
    return (
      <div className="container mx-auto flex min-h-[50vh] items-center justify-center px-4">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Laster handlekurven" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-20 md:py-28">
        <div className="mx-auto max-w-md text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-card">
            <ShoppingBag className="h-7 w-7 text-primary" aria-hidden />
          </span>
          <h1 className="mt-6 font-serif font-normal text-4xl md:text-5xl tracking-tight">Handlekurven er tom</h1>
          {notices.length > 0 && <p className="mt-3 text-sm text-foreground/70">{notices.join(" ")}</p>}
          {emptyText && <p className="mt-3 text-foreground/70">{emptyText}</p>}
          <Button asChild size="lg" className="mt-8 rounded-full px-8">
            <Link href="/produkter">
              Gå til nettbutikken <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const subtotal = totalPrice();
  const freeShipping = FREE_SHIPPING_THRESHOLD != null && subtotal >= FREE_SHIPPING_THRESHOLD;
  const postage = freeShipping ? 0 : SHIPPING_COST;
  const collecting = Boolean(pickup) && delivery === "pickup";
  const shipping = collecting ? 0 : postage;
  const missing = FREE_SHIPPING_THRESHOLD != null ? FREE_SHIPPING_THRESHOLD - subtotal : 0;
  const subtotalOre = Math.round(subtotal * 100);
  const discountOre = discount ? discountAmountFor(discount, subtotalOre) : 0;
  // Bonus (members): a discount on the goods after the code, as the server will count it
  const usableBonusOre =
    bonus?.member ? bonusUsableFor(bonus.balanceOre, bonus.settings, { subtotalOre, discountOre, shippingOre: shipping * 100 }) : 0;
  const bonusOre = useBonus ? usableBonusOre : 0;
  const earnOre = bonus ? bonusEarnedFor(subtotalOre - discountOre - bonusOre, bonus.settings) : 0;
  // The gift card pays for what is left after the discount and bonus
  const giftOre = giftCard
    ? giftCardAmountFor(giftCard.balanceOre, { subtotalOre: subtotalOre - discountOre - bonusOre, shippingOre: shipping * 100 })
    : 0;
  const saleOre = subtotalOre - discountOre - bonusOre + shipping * 100;
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  // MVA is on the whole sale (a gift card only pays part of it), per rate
  const vat = orderVat({
    subtotalOre,
    discountOre: discountOre + bonusOre,
    shippingOre: shipping * 100,
    items: items.map((i) => ({ unitPriceOre: Math.round(i.price * 100), quantity: i.quantity, vatRate: i.vatRate })),
  });
  const vatLine = (
    <>
      {vat.byRate.map((part) => (
        <div key={part.rate} className="flex justify-between text-xs text-foreground/60">
          <dt>Herav mva. ({part.rate} %)</dt>
          <dd className="tabular-nums">{formatPrice(part.vatOre / 100)}</dd>
        </div>
      ))}
    </>
  );

  return (
    <div className="container mx-auto px-4 py-10 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Nettbutikk</p>
        <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight">Handlekurv</h1>
        <p className="mt-2 text-foreground/70">
          {count} {count === 1 ? "vare" : "varer"}
        </p>

        {notices.length > 0 && (
          <div role="status" className="mt-6 flex gap-3 rounded-2xl border border-[#E0CDB3] bg-[#F6F0E6] px-4 py-3 text-sm text-[#6B5235]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <ul className="space-y-1">
              {notices.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
          <ul className="divide-y rounded-2xl border bg-card shadow-sm">
            {items.map((item) => {
              const atMax = item.quantity >= Math.min(20, item.maxQuantity ?? 20);
              return (
                <li key={`${item.productId}-${item.variantId ?? ""}`} className="flex gap-4 p-4 md:p-5">
                  <Link
                    href={`/produkter/${item.productSlug}`}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border bg-white md:h-28 md:w-28"
                  >
                    {item.productImage ? (
                      <Image src={item.productImage} alt={item.productName} fill sizes="112px" className="object-cover" />
                    ) : (
                      <ShoppingBag className="m-auto h-full w-8 text-muted-foreground/30" aria-hidden />
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={`/produkter/${item.productSlug}`} className="font-medium leading-snug hover:underline underline-offset-2">
                          {item.productName}
                        </Link>
                        {item.variantName && <p className="mt-0.5 text-sm text-foreground/65">{item.variantName}</p>}
                        <p className="mt-1 text-sm text-foreground/65 tabular-nums">{formatPrice(item.price)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId, item.variantId)}
                        className="-mr-1 -mt-1 rounded-full p-1.5 text-foreground/50 hover:bg-secondary hover:text-foreground"
                        aria-label={`Fjern ${item.productName}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                      <div className="flex items-center rounded-full border bg-background">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity - 1, item.variantId)}
                          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary"
                          aria-label="Færre"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm tabular-nums" aria-label="Antall">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity + 1, item.variantId)}
                          disabled={atMax}
                          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-secondary disabled:opacity-35 disabled:hover:bg-transparent"
                          aria-label="Flere"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-medium tabular-nums">{formatPrice(item.price * item.quantity)}</span>
                    </div>
                    {item.maxQuantity != null && atMax && (
                      <p className="mt-2 text-xs text-foreground/60">Bare {item.maxQuantity} på lager</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="rounded-2xl border bg-card p-5 shadow-sm md:p-6 lg:sticky lg:top-28" aria-labelledby="sammendrag">
            <h2 id="sammendrag" className="font-serif text-2xl">Sammendrag</h2>

            {FREE_SHIPPING_THRESHOLD != null && (
              <div className="mt-4">
                <p className="flex items-center gap-2 text-sm">
                  <Truck className="h-4 w-4 text-primary" aria-hidden />
                  {freeShipping ? "Du har gratis frakt" : `${formatPrice(missing)} igjen til gratis frakt`}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <dl className="mt-5 space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-foreground/70">Varer</dt>
                <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-foreground/70">{collecting ? pickup!.label : pickupPoints ? "Frakt til hentested" : "Frakt"}</dt>
                {/* Before payment is open, the shop may have no shipping yet: «Gratis» would promise it (simulering 2026-11-28) */}
                <dd className="tabular-nums">{shipping === 0 ? ((paymentsEnabled && SHIPPING_SET) || collecting ? "Gratis" : "Kommer i neste steg") : formatPrice(shipping)}</dd>
              </div>
              {discount && (
                <div className="flex justify-between gap-3">
                  <dt className="flex min-w-0 items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">
                      Rabatt {discount.code} ({discountLabel(discount)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setDiscount(null)}
                      className="rounded-full p-0.5 text-foreground/50 hover:bg-secondary hover:text-foreground"
                      aria-label="Fjern rabattkoden"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </dt>
                  <dd className="shrink-0 tabular-nums">
                    {discountOre > 0 ? `−${formatPrice(discountOre / 100)}` : `Over ${formatPrice(discount.minSubtotalOre / 100)}`}
                  </dd>
                </div>
              )}
              {bonusOre > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="flex min-w-0 items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">Bonus</span>
                    <button
                      type="button"
                      onClick={() => setUseBonus(false)}
                      className="rounded-full p-0.5 text-foreground/50 hover:bg-secondary hover:text-foreground"
                      aria-label="Ikke bruk bonus"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </dt>
                  <dd className="shrink-0 tabular-nums">−{formatPrice(bonusOre / 100)}</dd>
                </div>
              )}
              {giftCard && (
                <>
                  <div className="flex justify-between border-t pt-2">
                    <dt className="text-foreground/70">Sum</dt>
                    <dd className="tabular-nums">{formatPrice(saleOre / 100)}</dd>
                  </div>
                  {vatLine}
                  <div className="flex justify-between gap-3">
                    <dt className="flex min-w-0 items-center gap-1.5">
                      <Gift className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">Gavekort {giftCard.code}</span>
                      <button
                        type="button"
                        onClick={() => setGiftCard(null)}
                        className="rounded-full p-0.5 text-foreground/50 hover:bg-secondary hover:text-foreground"
                        aria-label="Fjern gavekortet"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </dt>
                    <dd className="shrink-0 tabular-nums">−{formatPrice(giftOre / 100)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between border-t pt-3">
                <dt className="font-medium">{giftCard ? "Å betale" : "Totalt"}</dt>
                <dd className="font-serif text-3xl tabular-nums">{formatPrice((saleOre - giftOre) / 100)}</dd>
              </div>
              {!giftCard && vatLine}
              <p className="pt-1 text-right text-xs text-foreground/60">Navn og adresse fyller du inn i neste steg.</p>
            </dl>

            {bonus && earnOre > 0 && (
              <p className="mt-4 flex gap-2 rounded-xl bg-secondary/70 px-3.5 py-2.5 text-sm">
                <Coins className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                {bonus.member ? (
                  <span>
                    Du får <strong className="font-medium">{formatPrice(earnOre / 100)}</strong> i bonus når pakken er sendt.
                  </span>
                ) : (
                  <span>
                    Medlemmer får <strong className="font-medium">{formatPrice(earnOre / 100)}</strong> i bonus på dette kjøpet.{" "}
                    <Link
                      href={bonus.loggedIn ? "/kundeklubb#bli-medlem" : "/konto/logg-inn?neste=/handlekurv&klubb=1"}
                      className="font-medium underline underline-offset-2"
                    >
                      Bli medlem gratis
                    </Link>
                  </span>
                )}
              </p>
            )}

            {paymentsEnabled && pickup && (
              <fieldset className="mt-4 space-y-2 border-t pt-4 text-sm">
                <legend className="mb-2 font-medium">Levering</legend>
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input type="radio" name="levering" value="post" checked={!collecting} onChange={() => setDelivery("post")} className="h-4 w-4 accent-[var(--primary)]" />
                  <span>Send med posten · {postage === 0 ? "gratis" : formatPrice(postage)}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input type="radio" name="levering" value="pickup" checked={collecting} onChange={() => setDelivery("pickup")} className="h-4 w-4 accent-[var(--primary)]" />
                  <span>{pickup.label} · gratis</span>
                </label>
              </fieldset>
            )}

            {paymentsEnabled && pickupPoints && !collecting && <PickupPointPicker value={pickupPoint} onChange={setPickupPoint} />}

            {paymentsEnabled && (
              <div className="mt-4 space-y-3 border-t pt-4 text-sm">
                {bonus?.member && bonus.balanceOre > 0 && (
                  usableBonusOre > 0 ? (
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={useBonus}
                        onChange={(e) => setUseBonus(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                      />
                      <span>
                        Bruk <strong className="font-medium">{formatPrice(usableBonusOre / 100)}</strong> av bonusen din
                        <span className="block text-xs text-foreground/60">Du har {formatPrice(bonus.balanceOre / 100)} i bonus.</span>
                      </span>
                    </label>
                  ) : (
                    <p className="flex items-center gap-1.5 text-xs text-foreground/65">
                      <Coins className="h-3.5 w-3.5 text-primary" aria-hidden />
                      Du har {formatPrice(bonus.balanceOre / 100)} i bonus
                      {bonus.balanceOre < bonus.settings.minUseKr * 100 ? `, og kan bruke den fra ${formatPrice(bonus.settings.minUseKr)}.` : "."}
                    </p>
                  )
                )}
                {features.discountCodes && !discount && (
                  <div>
                    {discountOpen ? (
                      <form onSubmit={applyDiscount} className="flex gap-2">
                        <input
                          value={discountInput}
                          onChange={(e) => setDiscountInput(e.target.value)}
                          placeholder="Rabattkode"
                          aria-label="Rabattkode"
                          autoComplete="off"
                          autoCapitalize="characters"
                          required
                          className="h-10 min-w-0 flex-1 rounded-full border bg-background px-4 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <Button type="submit" variant="outline" disabled={checkingDiscount} className="h-10 rounded-full">
                          {checkingDiscount ? <Loader2 className="h-4 w-4 animate-spin" /> : "Bruk"}
                        </Button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDiscountOpen(true)}
                        className="inline-flex items-center gap-1.5 text-foreground/75 underline-offset-4 hover:text-foreground hover:underline"
                      >
                        <Tag className="h-4 w-4" aria-hidden /> Har du rabattkode?
                      </button>
                    )}
                    {discountError && (
                      <p role="alert" className="mt-2 text-xs text-[#7A4A42]">
                        {discountError}
                      </p>
                    )}
                  </div>
                )}
                {features.giftCards && (
                <div>
                {giftCard ? (
                  <p className="text-xs text-foreground/65">
                    {giftCard.balanceOre > giftOre
                      ? `Resten av saldoen, ${formatPrice((giftCard.balanceOre - giftOre) / 100)}, kan brukes senere. `
                      : ""}
                    {saleOre - giftOre <= STRIPE_MINIMUM_ORE &&
                      `Gavekortet dekker alt unntatt ${formatPrice(STRIPE_MINIMUM_ORE / 100)}, som er minstebeløpet for kortbetaling. `}
                  </p>
                ) : giftOpen ? (
                  <form onSubmit={applyGiftCard} className="flex gap-2">
                    <input
                      value={giftInput}
                      onChange={(e) => setGiftInput(e.target.value)}
                      placeholder={giftCardPlaceholder}
                      aria-label="Gavekortkode"
                      autoComplete="off"
                      autoCapitalize="characters"
                      required
                      className="h-10 min-w-0 flex-1 rounded-full border bg-background px-4 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <Button type="submit" variant="outline" disabled={checkingGift} className="h-10 rounded-full">
                      {checkingGift ? <Loader2 className="h-4 w-4 animate-spin" /> : "Bruk"}
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGiftOpen(true)}
                    className="inline-flex items-center gap-1.5 text-foreground/75 underline-offset-4 hover:text-foreground hover:underline"
                  >
                    <Gift className="h-4 w-4" aria-hidden /> Har du gavekort?
                  </button>
                )}
                {giftError && (
                  <p role="alert" className="mt-2 text-xs text-[#7A4A42]">
                    {giftError}
                  </p>
                )}
                </div>
                )}
              </div>
            )}

            {paymentsEnabled ? (
              <>
                <Button
                  size="lg"
                  onClick={() => checkout("stripe")}
                  disabled={pending || redirecting}
                  className="mt-5 h-12 w-full rounded-full text-base"
                >
                  {(pending || redirecting) && provider === "stripe" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sender deg til betaling …
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" /> Gå til betaling
                    </>
                  )}
                </Button>
                {vipps && !vippsStep && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      // What this device remembers from the last Vipps purchase
                      if (!details.name && !details.email) setDetails(rememberedDetails());
                      setVippsStep(true);
                    }}
                    disabled={pending || redirecting}
                    className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF5B24] text-base font-semibold text-white transition-colors hover:bg-[#E94A15] disabled:opacity-70"
                  >
                    Betal med <span className="font-bold tracking-tight">Vipps</span>
                  </button>
                )}
                {vipps && vippsStep && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      checkout("vipps");
                    }}
                  >
                    <VippsDetails value={details} onChange={setDetails} pickup={collecting} />
                    <button
                      type="submit"
                      disabled={pending || redirecting}
                      className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FF5B24] text-base font-semibold text-white transition-colors hover:bg-[#E94A15] disabled:opacity-70"
                    >
                      {(pending || redirecting) && provider === "vipps" ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Åpner Vipps …
                        </>
                      ) : (
                        <>
                          Gå til <span className="font-bold tracking-tight">Vipps</span>
                        </>
                      )}
                    </button>
                    <button type="button" onClick={() => setVippsStep(false)} className="mt-2 w-full text-center text-sm text-foreground/70 hover:text-foreground">
                      Tilbake
                    </button>
                  </form>
                )}
                {error && (
                  <p role="alert" className="mt-3 text-sm text-[#7A4A42]">
                    {error}
                  </p>
                )}
                <p className="mt-3 text-center text-xs text-foreground/60">
                  Ved å gå videre godtar du{" "}
                  <Link href="/salgsbetingelser" className="underline underline-offset-2">
                    salgsbetingelsene
                  </Link>
                  .
                </p>
              </>
            ) : (
              <div className="mt-5 rounded-xl bg-secondary/70 p-4 text-sm text-foreground/80">
                <p className="font-medium text-foreground">Bestilling på nett åpner snart</p>
                <p className="mt-1">
                  {PHONE ? (
                    <>
                      Vil du ha produktene nå? Ring oss på{" "}
                      <a href={`tel:${PHONE.replace(/\s/g, "")}`} className="underline underline-offset-2">
                        {PHONE}
                      </a>{" "}
                      eller ta kontakt.
                    </>
                  ) : (
                    <>
                      Vil du ha produktene nå?{" "}
                      <Link href="/kontakt" className="underline underline-offset-2">
                        Ta kontakt
                      </Link>
                      .
                    </>
                  )}
                </p>
              </div>
            )}

            <Link href="/produkter" className="mt-4 block text-center text-sm text-foreground/70 hover:text-foreground">
              Fortsett å handle
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
