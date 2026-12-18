import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Store, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import OrderSummary from "@/components/order/OrderSummary";
import { getOrderByPublicId } from "../../../api/orders";
import { isStripeConfigured } from "@/lib/stripe/config";
import { syncPaidSession } from "@/lib/stripe/checkout";
import { isVippsConfigured } from "@/lib/vipps";
import { syncVippsOrder } from "@/lib/payments/vipps-orders";
import { siteConstants } from "@/lib/tenant/site-constants";
import ClearCart from "./ClearCart";
import PurchaseEvent from "./PurchaseEvent";
import { orderVat } from "@/lib/vat";
import { getWords } from "@/lib/tenant/get-words";


export const metadata: Metadata = {
  title: "Din bestilling",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ ordre?: string }>;
}

export default async function ConfirmationPage({ searchParams }: Props) {
  const w = await getWords();
  const { ADDRESS, EMAIL } = await siteConstants();
  const { ordre } = await searchParams;
  let order = ordre ? await getOrderByPublicId(ordre) : null;

  // The webhook may not have arrived yet: ask Stripe directly
  const pending = order?.status === "pending" ? order : null;
  if (pending?.stripeSessionId && (await isStripeConfigured())) {
    try {
      if (await syncPaidSession(pending.stripeSessionId)) order = await getOrderByPublicId(pending.publicId);
    } catch (error) {
      console.error("[confirmation] could not check Stripe session", { orderId: pending.id, error: String(error) });
    }
  }
  // Back from Vipps: ask Vipps how it went
  if (pending?.vippsReference && (await isVippsConfigured())) {
    try {
      await syncVippsOrder(pending);
      order = await getOrderByPublicId(pending.publicId);
    } catch (error) {
      console.error("[confirmation] could not check Vipps payment", { orderId: pending.id, error: String(error) });
    }
  }

  if (!order) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="font-serif font-normal text-4xl md:text-5xl">Fant ikke bestillingen</h1>
        <p className="mt-3 text-foreground/70">
          Har du betalt, får du kvittering på e-post. Spørsmål? Skriv til{" "}
          <a href={`mailto:${EMAIL}`} className="underline underline-offset-2">{EMAIL}</a>.
        </p>
        <Button asChild className="mt-8 rounded-full">
          <Link href="/produkter">Til nettbutikken</Link>
        </Button>
      </div>
    );
  }

  const paid = order.paidAt != null;
  const pickup = order.shippingMethod === "pickup";

  // Stopped in Vipps (or Stripe) without paying: the cart is kept so they can try again
  if (!paid && order.status === "cancelled") {
    return (
      <div className="container mx-auto px-4 py-20 text-center md:py-28">
        <div className="mx-auto max-w-md">
          <h1 className="font-serif font-normal text-4xl md:text-5xl">Betalingen ble ikke fullført</h1>
          <p className="mt-3 text-foreground/70">Ingen penger er trukket. Varene ligger fortsatt i handlekurven.</p>
          <Button asChild size="lg" className="mt-8 rounded-full px-8">
            <Link href="/handlekurv">Tilbake til handlekurven</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 md:py-20">
      <ClearCart />
      {paid && (
        <PurchaseEvent
          orderId={order.id}
          value={orderVat(order).salesOre / 100}
          tax={orderVat(order).vatOre / 100}
          shipping={order.shippingOre / 100}
          coupon={order.discountCode}
          paymentType={order.paymentProvider === "vipps" ? "Vipps" : "Kort/Klarna"}
          items={order.items.map((i) => ({
            item_id: String(i.productId ?? i.name),
            item_name: i.name,
            item_variant: i.variantName || undefined,
            price: i.unitPriceOre / 100,
            quantity: i.quantity,
          }))}
        />
      )}
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          {paid ? (
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden />
          ) : (
            <Clock className="mx-auto h-12 w-12 text-primary" aria-hidden />
          )}
          <p className="mt-5 text-xs uppercase tracking-[0.3em] text-muted-foreground">Ordre {order.id}</p>
          <h1 className="mt-2 font-serif font-normal text-5xl md:text-6xl tracking-tight">
            {paid ? "Takk for bestillingen!" : "Vi venter på betalingen"}
          </h1>
          <p className="mt-4 text-foreground/75">
            {paid
              ? `Kvitteringen sendes til ${order.email}.`
              : "Det kan ta et lite øyeblikk. Last siden på nytt om litt – du får kvittering på e-post når betalingen er bekreftet."}
          </p>
        </div>

        {paid && (
          <div className="mt-10 flex gap-4 rounded-2xl border bg-card p-5 shadow-sm">
            {pickup ? (
              <Store className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            ) : (
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            )}
            <div className="text-sm">
              <p className="font-medium">
                {pickup ? `Hentes ${w.atPlace}` : order.pickupPoint ? `Sendes til ${order.pickupPoint.name}` : "Sendes til nærmeste hentested"}
              </p>
              <p className="mt-1 text-foreground/75">
                {pickup
                  ? `Vi gir beskjed når varene er klare, vanligvis innen 1 virkedag. Adresse: ${ADDRESS}.`
                  : order.pickupPoint
                  ? `${order.pickupPoint.address1}, ${order.pickupPoint.postcode} ${order.pickupPoint.city}. Det tar vanligvis 2–7 dager før pakken er fram, og Posten/Bring gir beskjed på SMS når den kan hentes.`
                  : `Pakken sendes til hentestedet nærmest ${[order.addressLine1, `${order.postalCode} ${order.city}`].filter((s) => s.trim()).join(", ")}, og det tar vanligvis 2–7 dager før den er fram. Posten/Bring gir beskjed på SMS når pakken kan hentes.`}
              </p>
            </div>
          </div>
        )}

        <section className="mt-4 rounded-2xl border bg-card p-5 shadow-sm md:p-6" aria-labelledby="bestilling">
          <h2 id="bestilling" className="mb-4 font-serif text-2xl">Din bestilling</h2>
          <OrderSummary order={order} receipt={paid} />
        </section>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="rounded-full px-8">
            <Link href="/produkter">
              Fortsett å handle <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          {order.customerId && (
            <Button asChild size="lg" variant="outline" className="rounded-full px-8">
              <Link href="/konto/ordrer">Mine ordrer</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
