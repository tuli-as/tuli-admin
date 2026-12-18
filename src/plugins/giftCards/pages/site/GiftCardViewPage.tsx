import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, Clock, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import GiftCardVisual from "../../components/GiftCardVisual";
import { getGiftCardByPublicId } from "../../lib/gift-cards";
import { isStripeConfigured } from "@/lib/stripe/config";
import { syncPaidSession } from "@/lib/stripe/checkout";
import { siteConstants } from "@/lib/tenant/site-constants";
import { formatPrice, externalLinkProps } from "@/lib/utils";
import PrintButton from "./PrintButton";
import ShareButton from "./ShareButton";
import { getWords } from "@/lib/tenant/get-words";


export const metadata: Metadata = {
  title: "Gavekort",
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function GiftCardViewPage({ params }: Props) {
  const w = await getWords();
  const { ADDRESS, BOOKING_URL, SITE_HOST } = await siteConstants();
  const { id } = await params;
  let card = await getGiftCardByPublicId(id);
  if (!card || card.status === "cancelled") notFound();

  // Back from Stripe before the webhook: ask Stripe directly
  const pending = card.status === "pending" ? card : null;
  if (pending?.stripeSessionId && (await isStripeConfigured())) {
    try {
      if (await syncPaidSession(pending.stripeSessionId)) card = await getGiftCardByPublicId(id);
    } catch (error) {
      console.error("[gift-card] could not check Stripe session", { giftCardId: pending.id, error: String(error) });
    }
  }
  if (!card) notFound();

  if (card.status === "pending") {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <Clock className="mx-auto h-12 w-12 text-primary" aria-hidden />
        <h1 className="mt-5 font-serif font-normal text-4xl md:text-5xl">Vi venter på betalingen</h1>
        <p className="mx-auto mt-3 max-w-md text-foreground/75">
          Det kan ta et lite øyeblikk. Last siden på nytt om litt, så kommer gavekortet her.
        </p>
      </div>
    );
  }

  const used = card.balanceOre < card.amountOre;

  return (
    <div className="container mx-auto px-4 py-10 md:py-16 print:py-0">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 text-center print:hidden">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Gavekort</p>
          <h1 className="mt-2 font-serif font-normal text-4xl md:text-5xl tracking-tight">
            {card.recipientName ? `Til ${card.recipientName}` : "Ditt gavekort"}
          </h1>
          <p className="mt-3 text-foreground/75">
            Skriv det ut, eller send lenken til denne siden. Den som har koden, kan bruke gavekortet.
          </p>
        </div>

        <GiftCardVisual
          brand={(await siteConstants()).BRAND_NAME}
          amountOre={card.amountOre}
          code={card.code}
          recipientName={card.recipientName}
          message={card.message}
          expiresAt={card.expiresAt}
        />

        {used && (
          <p className="mt-4 text-center text-sm">
            Igjen på kortet: <span className="font-medium">{formatPrice(card.balanceOre / 100)}</span>
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3 print:hidden">
          <PrintButton />
          <ShareButton brand={(await siteConstants()).BRAND_NAME} />
        </div>

        <section className="mt-10 rounded-2xl border bg-card p-5 text-sm shadow-sm md:p-6 print:mt-6 print:border-0 print:p-0 print:shadow-none">
          <h2 className="font-serif text-2xl">Slik bruker du gavekortet</h2>
          <ul className="mt-3 space-y-2 text-foreground/80">
            <li className="flex gap-2">
              <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>
                {w.atPlace.charAt(0).toUpperCase() + w.atPlace.slice(1)} ({ADDRESS}): bestill time, og vis gavekortet når du betaler.{" "}
                <a href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)} className="underline underline-offset-2 print:no-underline">
                  Bestill time
                </a>
              </span>
            </li>
            <li className="flex gap-2">
              <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>I nettbutikken på {SITE_HOST}: skriv koden under «Har du gavekort?» i handlekurven.</span>
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Det som er igjen, kan brukes senere. Gavekortet kan ikke byttes i kontanter.
          </p>
        </section>

        <div className="mt-8 text-center print:hidden">
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/">Til forsiden</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
