import Image from "next/image";
import { ShoppingBag } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import type { OrderWithItems } from "@/plugins/shop/api/orders";
import { orderVat } from "@/lib/vat";
import { siteConstants } from "@/lib/tenant/site-constants";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

/**
 * Items and totals of an order; used on the confirmation page, in the account and in admin.
 * With `receipt`, the seller details a receipt must show (org. number with MVA, date).
 */
export default async function OrderSummary({ order, receipt = false }: { order: OrderWithItems; receipt?: boolean }) {
  const { ADDRESS, COMPANY_NAME, ORG_NUMBER } = await siteConstants();
  const vat = orderVat(order);
  return (
    <div>
      <ul className="divide-y">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-white">
              {item.image ? (
                <Image src={item.image} alt="" fill sizes="56px" className="object-cover" />
              ) : (
                <ShoppingBag className="m-auto h-full w-5 text-muted-foreground/30" aria-hidden />
              )}
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium leading-snug">{item.name}</p>
              <p className="text-foreground/65">
                {item.variantName && `${item.variantName} · `}
                {item.quantity} × {formatPrice(item.unitPriceOre / 100)}
              </p>
            </div>
            <span className="text-sm font-medium tabular-nums">{formatPrice((item.unitPriceOre * item.quantity) / 100)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-foreground/70">Varer</dt>
          <dd className="tabular-nums">{formatPrice(order.subtotalOre / 100)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-foreground/70">{order.shippingMethod === "pickup" ? "Hentes i klinikken" : "Frakt"}</dt>
          <dd className="tabular-nums">{order.shippingOre === 0 ? "Gratis" : formatPrice(order.shippingOre / 100)}</dd>
        </div>
        {order.discountOre - order.bonusOre > 0 && (
          <div className="flex justify-between">
            <dt className="text-foreground/70">Rabatt{order.discountCode && ` (${order.discountCode})`}</dt>
            <dd className="tabular-nums">−{formatPrice((order.discountOre - order.bonusOre) / 100)}</dd>
          </div>
        )}
        {order.bonusOre > 0 && (
          <div className="flex justify-between">
            <dt className="text-foreground/70">Bonus</dt>
            <dd className="tabular-nums">−{formatPrice(order.bonusOre / 100)}</dd>
          </div>
        )}
        <div className="flex justify-between pt-1 font-medium">
          <dt>Totalt</dt>
          <dd className="tabular-nums">{formatPrice(vat.salesOre / 100)}</dd>
        </div>
        {vat.byRate.map((part) => (
          <div key={part.rate} className="flex justify-between text-xs text-foreground/60">
            <dt>Herav mva. ({part.rate} %)</dt>
            <dd className="tabular-nums">{formatPrice(part.vatOre / 100)}</dd>
          </div>
        ))}
        {order.giftCardOre > 0 && (
          <>
            <div className="flex justify-between pt-1">
              <dt className="text-foreground/70">Betalt med gavekort ({order.giftCardCode})</dt>
              <dd className="tabular-nums">{formatPrice(order.giftCardOre / 100)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">Resten betalt</dt>
              <dd className="tabular-nums">{formatPrice(order.totalOre / 100)}</dd>
            </div>
          </>
        )}
      </dl>
      {receipt && (
        <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-foreground/60">
          Selger: {COMPANY_NAME}
          {ORG_NUMBER && `, org.nr. ${ORG_NUMBER.replace(/\D/g, "").replace(/(\d{3})(?=\d)/g, "$1 ")} MVA`}
          {ADDRESS && `, ${ADDRESS}`}.
          <br />
          Ordre {order.id}, {dateFormat.format(order.paidAt ?? order.createdAt)}.
        </p>
      )}
    </div>
  );
}
