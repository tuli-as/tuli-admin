import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Coins, Mail, Percent, ShoppingBag, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import MemberCard from "@/components/club/MemberCard";
import AccountForm from "@/app/sites/[tenant]/(shop)/konto/logg-inn/AccountForm";
import { joinClubAction } from "@/app/sites/[tenant]/(shop)/konto/actions";
import SmsOptIn from "@/components/club/SmsOptIn";
import { getCustomer } from "@/lib/auth/customer";
import { googleOffered } from "@/lib/auth/google";
import { isAuthConfigured } from "@/lib/auth/server";
import { getMembership } from "../../../api/club";
import { getBonusSettings } from "../../../api/bonus";
import { bonusRulesText, earnRateLabel } from "../../../shared/bonus-rules";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";
import { siteSettings } from "@/lib/tenant/render";
import { copyText } from "@/lib/tenant/copy";
import { externalLinkProps } from "@/lib/utils";


export async function generateMetadata(): Promise<Metadata> {
  const [{ CLUB_NAME, BRAND_NAME }, site] = await Promise.all([siteConstants(), siteSettings()]);
  return { title: CLUB_NAME ? `Kundeklubb – ${CLUB_NAME}` : "Kundeklubb", description: copyText(site, "kundeklubb.description", { brand: BRAND_NAME, club: CLUB_NAME }), alternates: { canonical: "/kundeklubb" } };
}

/**
 * The members' benefits, as the business wrote them (copy «kundeklubb.fordeler», one a line: «Tittel |
 * Tekst», Ryan 2026-11-26), each with a picture that fits what it is. A business promises only what it
 * has set up: without its own, the offers by e-mail every member gets.
 */
function ownBenefits(lines: string) {
  return lines
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter(([title]) => title)
    .map(([title, text = ""]) => ({
      icon: /nett|handle/i.test(title) ? ShoppingBag : /%|rabatt/i.test(title) ? Percent : /nyhet|e-post|tilbud/i.test(title) ? Mail : Sparkles,
      title,
      text,
    }));
}

export default async function CustomerClubPage() {
  const { BOOKING_URL, CLUB_NAME: clubName, CLUB_WELCOME_CODE, BRAND_NAME } = await siteConstants();
  const [customer, bonus, site, { modules }] = await Promise.all([getCustomer(), getBonusSettings(), siteSettings(), getTenant()]);
  const membership = customer ? await getMembership(customer) : null;
  // The business's own texts, picture and benefits (copy, Ryan 2026-11-26); the bonus when it is on
  const CLUB_NAME = clubName || "Kundeklubb";
  const vars = { brand: BRAND_NAME, club: CLUB_NAME, code: CLUB_WELCOME_CODE };
  const picture = copyText(site, "kundeklubb.bilde");
  const terms = copyText(site, "kundeklubb.vilkar");
  const bonusBenefit = { icon: Coins, title: `Bonus på alt du handler`, text: `${earnRateLabel(bonus)} i nettbutikken, som du bruker som rabatt.` };
  const own = ownBenefits(copyText(site, "kundeklubb.fordeler"));
  // A business that chose its trade at sign-up promises only what is switched on: bonus with a shop to earn
  // it in, offers by e-mail with the newsletter, and no SMS, which is not offered (simulering 2026-11-29,
  // V12). One set up by Tuli (no industry) keeps its page as it is.
  const chosen = Boolean(site.industry);
  const on = { bonus: bonus.enabled && (!chosen || Boolean(modules.shop)), newsletter: !chosen || Boolean(modules.newsletter) };
  const allBenefits = [
    ...(own.length ? own.slice(0, 1) : []),
    ...(on.bonus ? [bonusBenefit] : []),
    ...(own.length ? own.slice(1) : on.newsletter ? [{ icon: Mail, title: "Tilbud og nyheter", text: "Tilbud og nyheter på e-post før alle andre." }] : []),
  ];
  // The default texts promise offers by e-mail: without the newsletter, the parts that hold (the owner's own stay)
  const noMail = chosen && !on.newsletter;
  const intro = noMail && !site.copy?.["kundeklubb.intro"] ? `Gratis medlemskap hos ${BRAND_NAME}.` : copyText(site, "kundeklubb.intro", vars);
  const memberText = noMail && !site.copy?.["kundeklubb.medlem"] ? "Medlemskortet finner du under Min konto." : copyText(site, "kundeklubb.medlem", vars);
  // Nothing else to promise: the card members have
  if (!allBenefits.length) allBenefits.push({ icon: Sparkles, title: "Medlemskort", text: "Medlemskortet ditt ligger under Min konto." });

  return (
    <div className="pb-16 md:pb-24">
      <section className="container mx-auto px-4 pt-10 md:pt-16">
        <div className={`mx-auto grid max-w-6xl items-center gap-8 md:gap-14 ${picture ? "md:grid-cols-2" : ""}`}>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Kundeklubb</p>
            <h1 className="font-serif font-normal text-5xl md:text-7xl tracking-tight text-balance">{CLUB_NAME}</h1>
            <p className="mt-5 max-w-md text-lg text-foreground/75 leading-relaxed">
              {intro}
            </p>
            <Button asChild size="lg" className="mt-8 rounded-full px-8">
              <a href="#bli-medlem">
                {membership ? "Se medlemskortet" : "Bli medlem gratis"} <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
          {picture && (
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
            <Image
              src={picture}
              alt={`${CLUB_NAME || "Medlemskort"}`}
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          )}
        </div>
      </section>

      <section className="container mx-auto px-4 mt-16 md:mt-24" aria-labelledby="fordeler">
        <div className="mx-auto max-w-6xl">
          <h2 id="fordeler" className="font-serif font-normal text-4xl md:text-5xl tracking-tight mb-8">Fordeler</h2>
          <ul className={`grid gap-3 sm:grid-cols-2 ${allBenefits.length > 5 ? "lg:grid-cols-3" : allBenefits.length < 5 ? "lg:grid-cols-3" : "lg:grid-cols-5"}`}>
            {allBenefits.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border bg-card p-5 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                </span>
                <p className="mt-4 font-medium leading-snug">{title}</p>
                <p className="mt-1 text-sm text-foreground/70">{text}</p>
              </li>
            ))}
          </ul>
          {on.bonus && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-foreground/75 underline-offset-4 hover:underline">Vilkår for bonus</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/70">
                {bonusRulesText(bonus).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          )}
          {terms && <p className="mt-4 text-xs text-muted-foreground">{terms}</p>}
        </div>
      </section>

      <section id="bli-medlem" className="container mx-auto scroll-mt-28 px-4 mt-16 md:mt-24" aria-labelledby="medlemskap">
        <div className="mx-auto grid max-w-5xl items-start gap-10 md:grid-cols-2 lg:gap-16">
          {membership && customer ? (
            <>
              <div className="md:pt-4">
                <h2 id="medlemskap" className="font-serif font-normal text-4xl md:text-5xl tracking-tight">Du er medlem</h2>
                <p className="mt-4 text-foreground/75 leading-relaxed">{memberText}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  {modules.shop && (
                    <Button asChild className="rounded-full">
                      <Link href="/produkter">Til nettbutikken</Link>
                    </Button>
                  )}
                  {BOOKING_URL && (
                    <Button asChild variant="outline" className="rounded-full">
                      <a href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                        <CalendarCheck className="h-4 w-4" /> Bestill time
                      </a>
                    </Button>
                  )}
                </div>
              </div>
              <MemberCard name={customer.name} since={membership.joinedAt} />
            </>
          ) : (
            <>
              <div className="md:pt-4">
                <h2 id="medlemskap" className="font-serif font-normal text-4xl md:text-5xl tracking-tight">Bli medlem</h2>
                <p className="mt-4 text-foreground/75 leading-relaxed">
                  {customer
                    ? `Hei, ${customer.name}! Du har allerede konto. Ett trykk, så er du medlem.`
                    : "Medlemskapet er knyttet til en konto hos oss. Der finner du medlemskortet, velkomstkoden og ordrene dine."}
                </p>
                <p className="mt-3 text-sm text-foreground/65">
                  {on.newsletter ? "Som medlem får du tilbud og nyheter på e-post. " : ""}Du kan melde deg ut når du vil under Min konto.
                </p>
              </div>
              <div className="rounded-3xl border bg-card p-6 shadow-sm md:p-8">
                {customer ? (
                  <form action={joinClubAction} className="space-y-4">
                    <input type="hidden" name="source" value="kundeklubb" />
                    <p className="text-sm text-foreground/75">
                      Medlemskapet registreres på <span className="font-medium text-foreground">{customer.email}</span>.
                    </p>
                    {!chosen && <SmsOptIn />}
                    <Button type="submit" size="lg" className="h-12 w-full rounded-full tracking-wider uppercase text-sm">
                      Bli medlem
                    </Button>
                  </form>
                ) : (await isAuthConfigured()) ? (
                  <AccountForm google={await googleOffered()} next="/kundeklubb#bli-medlem" initialMode="register" joinClub {...(chosen ? { emailOffers: on.newsletter, sms: false } : {})} />
                ) : (
                  <p className="text-foreground/75">Innmelding er ikke tilgjengelig akkurat nå.</p>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
