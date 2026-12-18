import { codePlaceholder } from "@/plugins/giftCards/api";
import type { Metadata } from "next";
import { hasDatabase } from "@/db";
import { isStripeConfigured } from "@/lib/stripe/config";
import { hasProfraktKey, shippingProduct } from "../../../api/shipping";
import { isVippsConfigured } from "@/lib/vipps";
import CartView from "./CartView";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";

export const metadata: Metadata = {
  title: "Handlekurv",
  robots: { index: false, follow: false },
};

export default async function CartPage() {
  const [stripe, profrakt, product, vipps, site, { modules, settings }] = await Promise.all([
    isStripeConfigured(),
    hasProfraktKey(),
    shippingProduct(),
    isVippsConfigured(),
    siteConstants(),
    getTenant(),
  ]);
  return (
    <CartView
      paymentsEnabled={hasDatabase() && stripe}
      pickupPoints={profrakt && Boolean(product) && settings.shipping.pickupChoice !== false}
      // Collected from the business, free (shipping.pickupInCart, such as a farm, Ryan 2026-11-27)
      pickup={settings.shipping.pickupInCart ? { label: site.PICKUP_LABEL } : null}
      vipps={hasDatabase() && vipps}
      site={{ FREE_SHIPPING_THRESHOLD: site.FREE_SHIPPING_THRESHOLD, SHIPPING_COST: site.SHIPPING_COST, SHIPPING_SET: site.SHIPPING_SET, PHONE: site.PHONE }}
      features={{ giftCards: Boolean(modules.giftCards), discountCodes: Boolean(modules.discountCodes), bonus: Boolean(modules.club) }}
      giftCardPlaceholder={await codePlaceholder()}
      emptyText={copyText(settings, "handlekurv.tom")}
    />
  );
}
