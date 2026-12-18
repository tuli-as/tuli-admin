import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Mail, Phone, Store, Truck } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getOrder } from "../../../../api/orders";
import { orderBonusRows } from "@/plugins/club/api/bonus";
import { formatPrice } from "@/lib/utils";
import OrderSummary from "@/components/order/OrderSummary";
import OrderStatus from "@/components/admin/OrderStatus";
import OrderActions from "./OrderActions";
import ShippingLabel from "./ShippingLabel";
import ResendReceipt from "./ResendReceipt";
import { orderParcel, hasProfraktKey, isProfraktStage, labelProducts, shippingProduct, trackingUrl } from "../../../../api/shipping";


const dateFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return { title: `Ordre ${id}` };
}

export default async function AdminOrderPage({ params }: Props) {
  await requireAdminPage();
  const { id } = await params;
  const order = Number.isInteger(Number(id)) ? await getOrder(Number(id)) : null;
  if (!order) notFound();

  const pickup = order.shippingMethod === "pickup";
  const timeline = [
    { label: "Opprettet", date: order.createdAt },
    { label: "Betalt", date: order.paidAt },
    { label: pickup ? "Klar til henting" : "Sendt", date: order.shippedAt },
  ].filter((t) => t.date);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/ordrer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Alle ordrer
      </Link>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl md:text-4xl">Ordre {order.id}</h1>
        <OrderStatus order={order} />
      </div>

      {/* Two columns only where both fit; the left one may shrink, so nothing makes the page scroll sideways
          (Ryan 2026-11-27) */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {!pickup && (order.status === "paid" || order.shipmentId) && order.status !== "cancelled" && (
            <ShippingLabel
              id={order.id}
              configured={(await hasProfraktKey()) && Boolean(await shippingProduct())}
              shipmentId={order.shipmentId}
              labelUrl={order.labelUrl}
              trackingNumber={order.trackingNumber}
              trackingHref={order.trackingUrl || (order.trackingNumber ? trackingUrl(order.trackingNumber) : null)}
              parcel={await orderParcel(order.id)}
              products={(await labelProducts()).filter((p) => p.label)}
              stage={await isProfraktStage()}
            />
          )}
          <OrderActions
            id={order.id}
            status={order.status}
            paid={order.paidAt != null}
            pickup={pickup}
            trackingNumber={order.trackingNumber}
            note={order.note}
          />
          <section className="glass-kort rounded-[22px] p-5" aria-labelledby="varer">
            <h2 id="varer" className="mb-4 font-medium">Varer</h2>
            <OrderSummary order={order} />
          </section>
        </div>

        <aside className="min-w-0 space-y-4 break-words">
          <section className="glass-kort rounded-[22px] p-5 text-sm" aria-labelledby="kunde">
            <h2 id="kunde" className="mb-3 font-medium">Kunde</h2>
            {order.name && <p>{order.name}</p>}
            {order.email && (
              <a href={`mailto:${order.email}`} className="mt-1 flex items-center gap-2 break-all text-primary hover:underline">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden /> {order.email}
              </a>
            )}
            {order.phone && (
              <a href={`tel:${order.phone}`} className="mt-1 flex items-center gap-2 text-primary hover:underline">
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden /> {order.phone}
              </a>
            )}
            {!order.name && !order.email && <p className="text-foreground/60">Ikke oppgitt (betalingen ble ikke fullført)</p>}
            {order.customerId && <p className="mt-2 text-xs text-foreground/60">Handlet med kundekonto</p>}
            {(order.bonusOre > 0 || order.bonusEarnOre > 0) && <OrderBonus order={order} />}
          </section>

          <section className="glass-kort rounded-[22px] p-5 text-sm" aria-labelledby="levering">
            <h2 id="levering" className="mb-3 flex items-center gap-2 font-medium">
              {pickup ? <Store className="h-4 w-4 text-primary" aria-hidden /> : <Truck className="h-4 w-4 text-primary" aria-hidden />}
              {pickup ? "Kunden henter selv" : "Sendes med Posten/Bring"}
            </h2>
            {!pickup && (
              <p className="mb-3 rounded-xl bg-secondary/60 px-3 py-2 leading-relaxed">
                <span className="block text-xs font-medium text-muted-foreground">Hentested</span>
                {order.pickupPoint ? (
                  <>
                    <span className="block font-medium">{order.pickupPoint.name}</span>
                    <span className="block">
                      {order.pickupPoint.address1}, {order.pickupPoint.postcode} {order.pickupPoint.city}
                    </span>
                  </>
                ) : (
                  <span className="block text-foreground/70">Ikke valgt – sendes til det nærmeste</span>
                )}
              </p>
            )}
            {order.addressLine1 ? (
              <address className="not-italic leading-relaxed">
                {order.name && <span className="block">{order.name}</span>}
                <span className="block">{order.addressLine1}</span>
                {order.addressLine2 && <span className="block">{order.addressLine2}</span>}
                <span className="block">
                  {order.postalCode} {order.city}
                </span>
                {order.country !== "NO" && <span className="block">{order.country}</span>}
              </address>
            ) : (
              <p className="text-foreground/60">Ingen adresse</p>
            )}
            {order.trackingNumber && (
              <p className="mt-3 text-foreground/70">
                Sporingsnummer:{" "}
                <a href={order.trackingUrl || trackingUrl(order.trackingNumber)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  {order.trackingNumber}
                </a>
              </p>
            )}
          </section>

          <section className="glass-kort rounded-[22px] p-5 text-sm" aria-labelledby="historikk">
            <h2 id="historikk" className="mb-3 font-medium">Historikk</h2>
            <ol className="space-y-2">
              {timeline.map((t) => (
                <li key={t.label} className="flex justify-between gap-3">
                  <span className="text-foreground/70">{t.label}</span>
                  <span className="text-right">{dateFormat.format(t.date!)}</span>
                </li>
              ))}
            </ol>
            {order.paidAt && (
              <p className="mt-4 rounded-xl bg-secondary/60 px-3 py-2">
                <span className="block text-xs font-medium text-muted-foreground">Betaling</span>
                {order.paymentProvider === "vipps" ? (
                  <>
                    Vipps ·{" "}
                    {order.status === "cancelled"
                      ? "refundert / frigjort"
                      : order.capturedAt
                        ? `trukket ${dateFormat.format(order.capturedAt)}`
                        : "reservert – trekkes når du markerer ordren som sendt"}
                  </>
                ) : (
                  "Stripe (kort, Klarna, Apple Pay / Google Pay)"
                )}
              </p>
            )}
            {order.stripePaymentIntentId && (
              <a
                href={`https://dashboard.stripe.com/payments/${order.stripePaymentIntentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                Se betalingen i Stripe <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            )}
            {order.paidAt && order.email && <ResendReceipt id={order.id} email={order.email} />}
          </section>
        </aside>
      </div>
    </div>
  );
}

const BONUS_LABELS: Record<string, string> = {
  use: "Bonus brukt",
  refund: "Bonus gitt tilbake",
  earn: "Bonus lagt til",
  reverse: "Bonus trukket tilbake",
};

/** What the order did with the customer's bonus */
async function OrderBonus({ order }: { order: { id: number; status: string; bonusOre: number; bonusEarnOre: number } }) {
  const rows = await orderBonusRows(order.id);
  const earned = rows.some((r) => r.kind === "earn");
  return (
    <div className="mt-3 border-t pt-3">
      <p className="text-xs font-medium text-muted-foreground">Bonus</p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((r) => (
          <li key={r.id} className="flex justify-between gap-2">
            <span>{BONUS_LABELS[r.kind] ?? r.kind}</span>
            <span className="tabular-nums">
              {r.amountOre > 0 ? "+" : "−"}
              {formatPrice(Math.abs(r.amountOre) / 100)}
            </span>
          </li>
        ))}
        {!earned && order.bonusEarnOre > 0 && order.status !== "cancelled" && (
          <li className="flex justify-between gap-2 text-foreground/60">
            <span>Gir når sendt</span>
            <span className="tabular-nums">+{formatPrice(order.bonusEarnOre / 100)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
