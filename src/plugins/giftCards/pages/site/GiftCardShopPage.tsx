import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, Gift, Printer, ShoppingBag, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasDatabase } from "@/db";
import { isStripeConfigured } from "@/lib/stripe/config";
import { activeGiftCardBonus, formatCampaignDate } from "@/plugins/campaigns/api/campaigns";
import { giftCardBonusText } from "../../lib/bonus";
import { siteConstants } from "@/lib/tenant/site-constants";
import { formatPrice } from "@/lib/utils";
import BuyGiftCardForm from "./BuyGiftCardForm";
import BalanceCheck from "./BalanceCheck";
import { codePlaceholder } from "../../lib/gift-cards";
import { getTenant } from "@/lib/tenant/context";
import { siteSettings } from "@/lib/tenant/render";
import { copyText } from "@/lib/tenant/copy";

export async function generateMetadata(): Promise<Metadata> {
  const [{ GIFT_CARD_MIN, GIFT_CARD_VALID_YEARS, BRAND_NAME }, site] = await Promise.all([siteConstants(), siteSettings()]);
  return {
    title: "Gavekort",
    description: copyText(site, "gavekort.description", { brand: BRAND_NAME, min: GIFT_CARD_MIN, years: GIFT_CARD_VALID_YEARS }),
    alternates: { canonical: "/gavekort" },
  };
}

// The gift card campaign starts and ends by date

export default async function GiftCardPage() {
  const [{ GIFT_CARD_VALID_YEARS, PHONE, GIFT_CARD_MIN, GIFT_CARD_MAX, GIFT_CARD_AMOUNTS, BRAND_NAME }, site, placeholder] = await Promise.all([siteConstants(), siteSettings(), codePlaceholder()]);
  // The business's own words and picture (copy, Ryan 2026-11-26)
  const picture = copyText(site, "gavekort.bilde");
  const where = copyText(site, "gavekort.sted");
  const Where = where.charAt(0).toUpperCase() + where.slice(1);
  const { modules } = await getTenant();
  const steps = [
    { icon: Gift, title: "Velg beløp", text: `Fra ${formatPrice(GIFT_CARD_MIN)} til ${formatPrice(GIFT_CARD_MAX)}, med navn og en hilsen.` },
    { icon: Printer, title: "Gi det bort", text: "Etter betaling får du gavekortet med en kode. Skriv det ut eller send lenken." },
    { icon: Sparkles, title: "Bruk det", text: copyText(site, "gavekort.bruk") },
  ];
  const paymentsEnabled = hasDatabase() && (await isStripeConfigured());
  const bonus = paymentsEnabled ? await activeGiftCardBonus() : null;

  return (
    <div className="pb-16 md:pb-24">
      <section className="container mx-auto px-4 pt-10 md:pt-16">
        <div className={`mx-auto grid max-w-6xl items-center gap-8 md:gap-14 ${picture ? "md:grid-cols-2" : ""}`}>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Gavekort</p>
            <h1 className="font-serif font-normal text-5xl md:text-7xl tracking-tight text-balance">{copyText(site, "gavekort.tittel", { brand: BRAND_NAME })}</h1>
            <p className="mt-5 max-w-md text-lg text-foreground/75 leading-relaxed">
              {modules.shop || site.copy?.["gavekort.text"] ? copyText(site, "gavekort.text", { brand: BRAND_NAME }) : `Et gavekort fra ${BRAND_NAME} kan brukes hos oss.`} Gyldig i{" "}
              {GIFT_CARD_VALID_YEARS} år.
            </p>
            <Button asChild size="lg" className="mt-8 rounded-full px-8">
              <a href="#kjop">
                Kjøp gavekort <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
          {picture && (
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
            <Image
              src={picture}
              alt={`Gavekort fra ${BRAND_NAME}`}
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          )}
        </div>
      </section>

      <section className="container mx-auto px-4 mt-16 md:mt-20" aria-label="Slik fungerer det">
        <ol className="mx-auto grid max-w-6xl gap-3 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="rounded-2xl border bg-card p-5 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
                <Icon className="h-4 w-4 text-primary" aria-hidden />
              </span>
              <p className="mt-4 font-medium">
                {i + 1}. {title}
              </p>
              <p className="mt-1 text-sm text-foreground/70">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="kjop" className="container mx-auto scroll-mt-28 px-4 mt-16 md:mt-20" aria-labelledby="kjop-tittel">
        <div className="mx-auto max-w-6xl">
          <h2 id="kjop-tittel" className="font-serif font-normal text-4xl md:text-5xl tracking-tight mb-8">
            Kjøp gavekort
          </h2>
          {bonus && (
            <div className="mb-8 flex max-w-3xl gap-4 rounded-2xl border border-[#E4CFC9] bg-[#F7EEEB] p-5 md:p-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white">
                <Gift className="h-4 w-4 text-[#7A4A42]" aria-hidden />
              </span>
              <div>
                <p className="font-medium">Kampanje: få {giftCardBonusText(bonus)} du kjøper</p>
                <p className="mt-1 text-sm text-foreground/75">
                  Bonusen kommer som et eget gavekort til deg på e-post, så du kan gi bort gavekortet og beholde bonusen selv.
                  {bonus.endsOn && ` Gjelder gavekort kjøpt på nett til og med ${formatCampaignDate(bonus.endsOn)}.`}
                </p>
              </div>
            </div>
          )}
          {paymentsEnabled ? (
            <BuyGiftCardForm brand={BRAND_NAME} codeFormat={placeholder} bonus={bonus} limits={{ GIFT_CARD_AMOUNTS, GIFT_CARD_MIN, GIFT_CARD_MAX }} />
          ) : (
            <div className="max-w-xl rounded-2xl border bg-card p-6 shadow-sm">
              <p className="font-medium">Kjøp på nett åpner snart</p>
              <p className="mt-2 text-foreground/75">
                {`Inntil videre kan du kjøpe gavekort ${where}`}
                {PHONE && (
                  <>
                    , eller ringe oss på{" "}
                    <a href={`tel:${PHONE.replace(/\s/g, "")}`} className="underline underline-offset-2">
                      {PHONE}
                    </a>
                  </>
                )}
                .
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="container mx-auto px-4 mt-16 md:mt-20" aria-label="Har du fått et gavekort?">
        <div className="mx-auto grid max-w-6xl gap-3 md:grid-cols-2">
          <BalanceCheck placeholder={placeholder} />
          <div className="rounded-2xl border bg-card p-5 shadow-sm md:p-6">
            <p className="font-serif text-2xl">Slik bruker du gavekortet</p>
            <ul className="mt-3 space-y-2 text-sm text-foreground/75">
              <li className="flex gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                {Where}: vis gavekortet eller oppgi koden når du betaler.
              </li>
              {modules.shop && (
              <li className="flex gap-2">
                <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />I nettbutikken: skriv koden under «Har
                du gavekort?» i handlekurven.
              </li>
              )}
              <li className="flex gap-2">
                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                Det som er igjen, kan brukes senere. Gavekortet kan ikke byttes i kontanter.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
