import type { Metadata } from "next";
import { Truck, RotateCcw, Clock, MapPin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { FAQJsonLd } from "@/components/seo/JsonLd";
import { siteConstants } from "@/lib/tenant/site-constants";
import { freeShippingSentence } from "@/lib/tenant/site-text";

export async function generateMetadata(): Promise<Metadata> {
  const { BRAND_NAME, FREE_SHIPPING_THRESHOLD } = await siteConstants();
  return {
    title: "Frakt og retur",
    description: `Informasjon om frakt og retur hos ${BRAND_NAME}.${freeShippingSentence(FREE_SHIPPING_THRESHOLD)} 14 dagers åpent kjøp.`,
    alternates: { canonical: "/frakt-og-retur" },
  };
}

const faqItems = (freeThreshold: number | null, cost: number) => [
  {
    question: "Hva koster frakt?",
    answer: `${freeThreshold != null ? `Gratis frakt ved kjøp over ${freeThreshold} kr. ` : ""}Standard frakt koster ${cost} kr. Vi sender med Posten/Bring til hentestedet nærmest adressen din.`,
  },
  {
    question: "Hvor lang er leveringstiden?",
    answer: "Det tar vanligvis 2–7 dager fra du bestiller til pakken er fram på hentestedet. Du får sporingsnummer når pakken er sendt, og Posten/Bring gir beskjed på SMS når den kan hentes.",
  },
  {
    question: "Kan jeg returnere varer?",
    answer: "Ja, du har 14 dagers åpent kjøp. Produktet må være uåpnet og i originalemballasje. Returkostnad dekkes av kunden.",
  },
];

export default async function ShippingPage() {
  const { EMAIL, PHONE, FREE_SHIPPING_THRESHOLD, SHIPPING_COST, COMPANY_NAME, ADDRESS } = await siteConstants();
  return (
    <>
      <FAQJsonLd items={faqItems(FREE_SHIPPING_THRESHOLD, SHIPPING_COST)} />
    <div className="container mx-auto px-4 py-10 md:py-14">
      <div className="max-w-3xl mx-auto">
        <h1 className="mb-8 break-words font-serif text-4xl font-normal tracking-tight text-balance md:text-6xl">Frakt og retur</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <Truck className="h-8 w-8 text-accent" />
              <h3 className="font-semibold text-lg">Frakt</h3>
              <ul className="text-sm text-muted-foreground space-y-2">
                {FREE_SHIPPING_THRESHOLD != null && <li>Gratis frakt ved kjøp over {FREE_SHIPPING_THRESHOLD} kr</li>}
                <li>Standard frakt: {SHIPPING_COST} kr</li>
                <li>Levering på 2–7 dager</li>
                <li>Sendes med Posten/Bring til nærmeste hentested</li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-3">
              <RotateCcw className="h-8 w-8 text-accent" />
              <h3 className="font-semibold text-lg">Retur</h3>
              <ul className="text-sm text-muted-foreground space-y-2">
                <li>14 dagers åpent kjøp</li>
                <li>Produktet må være uåpnet og i originalemballasje</li>
                <li>Returkostnad dekkes av kunden</li>
                <li>Refusjon innen 5-7 virkedager</li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-3">
              <Clock className="h-8 w-8 text-accent" />
              <h3 className="font-semibold text-lg">Leveringstid</h3>
              <ul className="text-sm text-muted-foreground space-y-2">
                <li>Vanligvis 2–7 dager før pakken er fram</li>
                <li>Sporingsnummer når pakken er sendt</li>
                <li>Vi sender kun innen Norge</li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 space-y-3">
              <MapPin className="h-8 w-8 text-accent" />
              <h3 className="font-semibold text-lg">Spørsmål om en bestilling?</h3>
              <ul className="text-sm text-muted-foreground space-y-2">
                <li>
                  <a href={`mailto:${EMAIL}`} className="underline underline-offset-2">{EMAIL}</a>
                </li>
                <li>{PHONE}</li>
                <li>Oppgi ordrenummeret, så hjelper vi deg raskere</li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="article-body">
          <h2>Slik returnerer du</h2>
          <ol>
            <li>
              Kontakt oss på{" "}
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a> for å melde
              retur.
            </li>
            <li>Pakk produktet i originalemballasjen.</li>
            <li>
              Send pakken til: {COMPANY_NAME}, {ADDRESS}.
            </li>
            <li>Refusjon behandles innen 5-7 virkedager etter mottatt retur.</li>
          </ol>
        </div>
      </div>
    </div>
    </>
  );
}
