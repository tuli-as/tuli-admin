import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireCustomer } from "@/lib/auth/customer";
import { hasDatabase } from "@/db";
import { listCustomerOrders } from "../../../../api/orders";
import OrderSummary from "@/components/order/OrderSummary";
import OrderStatusBadge from "@/components/order/OrderStatusBadge";
import { trackingUrl } from "../../../../api/shipping";


export const metadata: Metadata = {
  title: "Mine ordrer",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

export default async function OrdersPage() {
  const customer = await requireCustomer("/konto/ordrer");
  const orders = hasDatabase() ? await listCustomerOrders(customer) : [];

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/konto" className="mb-6 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Min konto
        </Link>
        <h1 className="font-serif font-normal text-5xl tracking-tight mb-8">Mine ordrer</h1>

        {orders.length === 0 ? (
          <div className="rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
            <Package className="mx-auto h-8 w-8 text-primary" aria-hidden />
            <p className="mt-4 font-serif text-2xl">Ingen ordrer ennå</p>
            <p className="mt-2 text-foreground/70">Når du handler i nettbutikken, finner du ordrene dine her.</p>
            <Button asChild className="mt-6 rounded-full">
              <Link href="/produkter">Gå til nettbutikken</Link>
            </Button>
          </div>
        ) : (
          <ul className="space-y-4">
            {orders.map((order) => (
              <li key={order.id} className="rounded-2xl border bg-card p-5 shadow-sm md:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-4">
                  <div>
                    <p className="font-medium">Ordre {order.id}</p>
                    <p className="text-sm text-foreground/65">{dateFormat.format(order.createdAt)}</p>
                  </div>
                  <OrderStatusBadge order={order} audience="customer" />
                </div>
                <OrderSummary order={order} receipt={order.paidAt != null} />
                {order.trackingNumber && (
                  <p className="mt-4 rounded-xl bg-secondary/60 px-3 py-2 text-sm">
                    Sporingsnummer:{" "}
                    <a href={order.trackingUrl || trackingUrl(order.trackingNumber)} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
                      {order.trackingNumber}
                    </a>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
