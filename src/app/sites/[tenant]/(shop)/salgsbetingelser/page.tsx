import type { Metadata } from "next";
import { getOwnText } from "@/plugins/pages/api/pages";
import OwnTextPage from "@/plugins/pages/shared/OwnTextPage";
import { Fragment } from "react";
import Link from "next/link";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite, getTenant } from "@/lib/tenant/context";
import { wordsFor } from "@/lib/tenant/words";
import { getBookingRules } from "@/plugins/booking/api";
import { formatPrice } from "@/lib/utils";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

async function pageMetadata(): Promise<Metadata> {
  const [{ COMPANY_NAME }, site, { modules }] = await Promise.all([siteConstants(), getSite(), getTenant()]);
  return {
    title: (await getOwnText("salgsbetingelser"))?.title ?? "Salgsbetingelser",
    description:
      site.industry && !modules.shop
        ? `Salgsbetingelser for ${COMPANY_NAME}. Les om vilkår for kjøp, betaling og avbestilling.`
        : `Salgsbetingelser for ${COMPANY_NAME}. Les om vilkår for kjøp, levering, retur og reklamasjon.`,
    alternates: { canonical: "/salgsbetingelser" },
  };
}

async function TermsPage() {
  const site = await getSite();
  const own = await getOwnText("salgsbetingelser");
  if (own) return <OwnTextPage page={own} />;
  // A business that chose its trade at sign-up gets terms for what it has switched on (simulering
  // 2026-11-29, F6); those set up by Tuli (no industry) keep the shop's terms below
  if (site.industry) return <ModuleTerms />;
  const { EMAIL, FREE_SHIPPING_THRESHOLD, SHIPPING_COST, COMPANY_NAME, ORG_NUMBER, ADDRESS } = await siteConstants();
  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="break-words font-serif text-4xl font-normal tracking-tight text-balance md:text-6xl">Salgsbetingelser</h1>
        <p className="mt-4 text-muted-foreground">
          Sist oppdatert: Februar 2026
        </p>

        <div className="article-body mt-8">
        <h2>1. Selger</h2>
        <p>
          {COMPANY_NAME}
          <br />
          {ORG_NUMBER && (
            <>
              Org.nr: {ORG_NUMBER}
              <br />
            </>
          )}
          {ADDRESS}
          <br />
          E-post: {EMAIL}
        </p>

        <h2>2. Priser</h2>
        <p>
          Alle priser i nettbutikken er oppgitt i norske kroner (NOK) inklusiv
          merverdiavgift. Totalkostnad for kjøpet vil fremkomme før
          bestillingen bekreftes, inkludert eventuelle fraktkostnader.
        </p>

        <h2>3. Betaling</h2>
        <p>
          Vi tilbyr følgende betalingsmåter: Visa, Mastercard, Klarna, Vipps,
          Apple Pay og Google Pay. Kort, Klarna, Apple Pay og Google Pay behandles
          sikkert via Stripe, og Vipps via Vipps MobilePay. Ved betaling med Vipps
          reserveres beløpet når du bestiller, og trekkes når varene sendes.
        </p>

        <h2>4. Levering</h2>
        <p>
          Vi sender med Posten/Bring til hentestedet nærmest leveringsadressen, kun innen Norge. Det tar vanligvis 2–7 dager før pakken er fram.{" "}
          {FREE_SHIPPING_THRESHOLD != null && `Gratis frakt ved kjøp over ${FREE_SHIPPING_THRESHOLD} kr. `}Standard fraktkostnad er {SHIPPING_COST} kr.
        </p>

        <h2>5. Angrerett</h2>
        <p>
          I henhold til angrerettloven har du 14 dagers angrerett fra du mottar
          varen. Varen må returneres i uåpnet og ubrukt stand i
          originalemballasje. Returkostnad dekkes av kjøper.
        </p>

        <h2>6. Reklamasjon</h2>
        <p>
          Ved feil eller mangler på produktet har du rett til å reklamere i
          henhold til forbrukerkjøpsloven. Kontakt oss på {EMAIL} for
          å melde reklamasjon.
        </p>

        <h2>7. Personvern</h2>
        <p>
          Vi behandler personopplysninger i samsvar med gjeldende lovverk. Les
          vår{" "}
          <Link href="/personvern">personvernerklæring</Link> for mer informasjon.
        </p>

        <h2>8. Tvister</h2>
        <p>
          Klager rettes til selger innen rimelig tid. Partene skal forsøke å
          løse eventuelle tvister i minnelighet. Dersom dette ikke lykkes, kan
          du ta kontakt med Forbrukertilsynet for mekling.
        </p>
        </div>
      </div>
    </div>
  );
}

/**
 * The terms built from what the business has switched on: the shop (delivery, right of withdrawal,
 * complaints), booking (payment per service, cancellation deadline, refund and fee as the business set
 * them, src/plugins/booking/lib/rules.ts), gift cards (validity) and courses (docs/kurs.md). Only what the
 * platform does today, and card as the only way to pay online (Stripe shows which cards and wallets).
 * NB: written by Tuli, not by a lawyer. Needs a legal read before Ryan relies on it.
 */
async function ModuleTerms() {
  const [c, site, { modules }] = await Promise.all([siteConstants(), getSite(), getTenant()]);
  const w = wordsFor(site);
  const rules = modules.booking ? await getBookingRules() : null;
  const sections: { title: string; body: React.ReactNode }[] = [];
  const add = (title: string, body: React.ReactNode) => sections.push({ title, body });
  const years = c.GIFT_CARD_VALID_YEARS;

  add(
    "Selger",
    <p>
      {c.COMPANY_NAME || c.BRAND_NAME}
      <br />
      {c.ORG_NUMBER && (
        <>
          Org.nr: {c.ORG_NUMBER}
          <br />
        </>
      )}
      {c.ADDRESS && (
        <>
          {c.ADDRESS}
          <br />
        </>
      )}
      E-post: {c.EMAIL}
    </p>,
  );
  add(
    "Priser",
    <p>
      Alle priser er oppgitt i norske kroner (NOK) inklusiv merverdiavgift. Totalprisen vises før du betaler{modules.shop ? ", inkludert eventuelle fraktkostnader" : ""}.
    </p>,
  );
  add("Betaling", <p>Betaling på nett skjer med kort, og behandles sikkert via Stripe.</p>);
  if (modules.shop) {
    add(
      "Levering",
      <p>
        Vi sender kun innen Norge. Leveringsmåte og fraktpris vises før du betaler.
        {c.SHIPPING_SET && ` ${c.FREE_SHIPPING_THRESHOLD != null ? `Gratis frakt ved kjøp over ${c.FREE_SHIPPING_THRESHOLD} kr. ` : ""}Standard fraktkostnad er ${c.SHIPPING_COST} kr.`}
      </p>,
    );
    add(
      "Angrerett",
      <p>
        I henhold til angrerettloven har du 14 dagers angrerett fra du mottar varen. Varen må returneres i uåpnet og ubrukt stand i
        originalemballasje. Returkostnad dekkes av kjøper.
      </p>,
    );
    add(
      "Reklamasjon",
      <p>
        Ved feil eller mangler på produktet har du rett til å reklamere i henhold til forbrukerkjøpsloven. Kontakt oss på {c.EMAIL} for å melde
        reklamasjon.
      </p>,
    );
  }
  if (rules) {
    const fee = rules.noShowFeeOre > 0 ? formatPrice(rules.noShowFeeOre / 100) : null;
    add(
      "Timebestilling",
      <>
        <p>
          Når du bestiller time, står det om {w.theService} betales med kort ved bestilling eller {w.atPlace}.
        </p>
        <p>
          Du kan avbestille selv under Min konto → Mine timer fram til {rules.cancelHours} timer før timen. Har du betalt på nett, får du da
          pengene tilbake til kortet{modules.giftCards ? " eller gavekortet" : ""} du betalte med. Etter fristen må du kontakte oss.
        </p>
        {fee && <p>Møter du ikke opp, eller avbestiller du etter fristen, kan vi kreve et gebyr på {fee}.</p>}
      </>,
    );
  }
  if (modules.courses) {
    add(
      "Kurs og arrangementer",
      <>
        <p>Du betaler med kort når du melder deg på. Gratis kurs bekreftes med en gang. Er kurset fullt, kan du sette deg på venteliste uten å betale.</p>
        <p>
          Du kan melde deg av selv under Min konto → Mine kurs fram til fristen som står ved kurset, og får da pengene tilbake. Etter fristen må du
          kontakte oss. Avlyser vi, får alle som har betalt pengene tilbake.
        </p>
      </>,
    );
  }
  if (modules.giftCards) {
    add(
      "Gavekort",
      <p>
        Gavekort gjelder i {years === 1 ? "ett år" : `${years} år`} fra det er betalt. Du kan sjekke saldoen på{" "}
        <Link href="/gavekort">gavekortsiden</Link>.{site.giftCards?.usage ? ` ${site.giftCards.usage}` : ""}
      </p>,
    );
  }
  add(
    "Personvern",
    <p>
      Vi behandler personopplysninger i samsvar med gjeldende lovverk. Les vår <Link href="/personvern">personvernerklæring</Link> for mer
      informasjon.
    </p>,
  );
  add(
    "Tvister",
    <p>
      Klager rettes til selger innen rimelig tid. Partene skal forsøke å løse eventuelle tvister i minnelighet. Dersom dette ikke lykkes, kan du
      ta kontakt med Forbrukertilsynet for mekling.
    </p>,
  );

  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <div className="mx-auto max-w-3xl">
        <h1 className="break-words font-serif text-4xl font-normal tracking-tight text-balance md:text-6xl">Salgsbetingelser</h1>
        <p className="mt-4 text-muted-foreground">Sist oppdatert: November 2026</p>
        <div className="article-body mt-8">
          {/* No element around each part: .article-body gives the space between its own children */}
          {sections.map(({ title, body }, i) => (
            <Fragment key={title}>
              <h2>
                {i + 1}. {title}
              </h2>
              {body}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

export default visitorPage(TermsPage);
export const generateMetadata = visitorMetadata(pageMetadata);
