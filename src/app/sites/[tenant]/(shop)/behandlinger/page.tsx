import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Clock, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTreatmentGroups, hasFromPrice, lowestPrice } from "@/lib/treatments";
import { categoryTheme } from "@/lib/treatment-theme";
import { siteConstants } from "@/lib/tenant/site-constants";
import { cn, formatPrice, externalLinkProps } from "@/lib/utils";
import { siteSettings } from "@/lib/tenant/render";
import { copyText } from "@/lib/tenant/copy";
import { Rich } from "@/components/sites/standard/Rich";
import { wordsFor } from "@/lib/tenant/words";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

async function pageMetadata(): Promise<Metadata> {
  const [site, { BRAND_NAME }] = await Promise.all([siteSettings(), siteConstants()]);
  return {
    // The business's own word: «Tjenester og priser» for a salon (simulering 2026-11-29, F11); the address stays
    title: `${wordsFor(site).Services} og priser`,
    description: copyText(site, "behandlinger.description", { brand: BRAND_NAME }),
    alternates: { canonical: "/behandlinger" },
  };
}

// Treatments are edited in the admin; changes show at once (cache cleared), at the latest after 5 min
export const revalidate = 300;

async function TreatmentsPage() {
  const [{ BOOKING_URL, PHONE, BRAND_NAME }, site] = await Promise.all([siteConstants(), siteSettings()]);
  const treatmentGroups = await getTreatmentGroups();
  const w = wordsFor(site);
  // No «Bestill time» to nowhere: a business that chose its trade and has neither booking nor a booking
  // address (simulering 2026-11-29, F5); those set up by Tuli (no industry) as before
  const canBook = Boolean(BOOKING_URL) || !site.industry;
  // The notes at the bottom (an age limit, member discounts …), as the business wrote them
  const notes = copyText(site, "behandlinger.notater").trim();
  const small = copyText(site, "behandlinger.notater.liten").trim();
  return (
    <div className="pb-16 md:pb-24">
      {/* Intro */}
      <header className="container mx-auto px-4 pt-10 md:pt-16 pb-10 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">
          {copyText(site, "behandlinger.eyebrow", { brand: BRAND_NAME })}
        </p>
        <h1 className="font-serif font-normal text-5xl md:text-7xl tracking-tight text-balance mb-5">
          {w.Services}
        </h1>
        <p className="max-w-xl mx-auto text-foreground/75 leading-relaxed mb-8">
          {treatmentGroups.length ? `Velg en kategori, og trykk på en ${w.service} for å lese mer og se alle priser.` : `${w.Services} og prisene våre kommer her snart.`}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-xs sm:max-w-none mx-auto">
          {canBook && (
            <Button size="lg" asChild className="tracking-wider uppercase text-sm px-7">
              <Link href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                <CalendarCheck className="mr-2 h-4 w-4" />
                Bestill time
              </Link>
            </Button>
          )}
          {PHONE && (
            <Button size="lg" variant="outline" asChild className="tracking-wider uppercase text-sm px-7">
              <a href={`tel:${PHONE.replace(/\s/g, "")}`}>
                <Phone className="mr-2 h-4 w-4" />
                {PHONE}
              </a>
            </Button>
          )}
        </div>
      </header>

      {/* Category overview */}
      <div className="container mx-auto px-4 mb-10 md:mb-14">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {treatmentGroups.map((group) => {
            const theme = categoryTheme(group);
            const Icon = theme.icon;
            const from = Math.min(...group.treatments.map(lowestPrice));
            return (
              <li key={group.slug}>
                <a
                  href={`#${group.slug}`}
                  className={cn(
                    "group flex h-full flex-col rounded-2xl border p-4 md:p-5 transition-all hover:-translate-y-0.5 hover:shadow-md",
                    theme.tint,
                    theme.border
                  )}
                >
                  <span
                    className={cn(
                      "mb-4 flex h-10 w-10 items-center justify-center rounded-full",
                      theme.soft,
                      theme.text
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="font-serif text-xl md:text-2xl leading-tight mb-1">{group.shortName}</span>
                  <span className="mt-auto pt-2 text-xs text-foreground/65">
                    {group.treatments.length}{" "}
                    {group.treatments.length === 1 ? w.service : w.services} · fra{" "}
                    {formatPrice(from)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Categories */}
      <div className="container mx-auto px-4 space-y-8 md:space-y-10">
        {treatmentGroups.map((group) => {
          const theme = categoryTheme(group);
          const Icon = theme.icon;
          return (
            <section
              key={group.slug}
              id={group.slug}
              aria-labelledby={`${group.slug}-tittel`}
              className={cn(
                "mx-auto max-w-6xl scroll-mt-24 rounded-3xl border p-4 sm:p-6 md:p-10",
                theme.tint,
                theme.border
              )}
            >
              <div className="mb-6 flex items-start gap-4 md:mb-8">
                <span
                  className={cn(
                    "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
                    theme.soft,
                    theme.text
                  )}
                >
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <div>
                  <h2
                    id={`${group.slug}-tittel`}
                    className="font-serif font-normal text-3xl md:text-5xl tracking-tight leading-tight"
                  >
                    {group.name}
                  </h2>
                  <p className="mt-2 max-w-2xl text-foreground/70 leading-relaxed">{group.intro}</p>
                </div>
              </div>

              <ul className="grid gap-3 md:grid-cols-2">
                {group.treatments.map((treatment) => (
                  <li key={treatment.slug}>
                    <Link
                      href={`/behandlinger/${treatment.slug}`}
                      className="group flex h-full items-center gap-4 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-black/5 transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-2xl leading-tight">{treatment.name}</h3>
                        <p className="mt-1 line-clamp-2 text-sm text-foreground/65 leading-relaxed">
                          {treatment.description}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          <span>
                            {hasFromPrice(treatment) && (
                              <span className="text-muted-foreground">fra </span>
                            )}
                            <span className="font-semibold">{formatPrice(lowestPrice(treatment))}</span>
                          </span>
                          {treatment.duration && (
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" aria-hidden />
                              {treatment.duration}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-0.5",
                          theme.soft,
                          theme.text
                        )}
                        aria-hidden
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {/* Good to know + not sure */}
      <div className="container mx-auto px-4 mt-12 md:mt-16">
        <div className={cn("mx-auto grid max-w-6xl gap-4", notes && "md:grid-cols-[1fr_1.4fr]")}>
          {/* The business's own «Godt å vite» (copy, Ryan 2026-11-26), with links as [tekst](/side) */}
          {notes && (
          <div className="rounded-3xl border bg-card p-6 md:p-8 text-sm text-foreground/75 space-y-2 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-foreground">
            <p className="font-serif text-2xl text-foreground mb-3">Godt å vite</p>
            {notes.split(/\n{2,}/).map((p) => (
              <p key={p}>
                <Rich text={p.trim()} />
              </p>
            ))}
            {small && <p className="pt-2 text-xs text-muted-foreground">{small}</p>}
          </div>
          )}
          <div
            data-header-dark
            className="rounded-3xl bg-footer px-6 py-10 md:px-10 text-footer-foreground"
          >
            <h2 className="font-serif font-normal text-3xl md:text-4xl mb-3">
              Usikker på hva som passer deg?
            </h2>
            <p className="text-footer-foreground/75 leading-relaxed mb-8 max-w-lg">
              {copyText(site, "behandlinger.usikker")}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              {canBook && (
                <Button
                  size="lg"
                  asChild
                  className="tracking-wider uppercase text-sm px-7 bg-footer-foreground text-footer hover:bg-footer-foreground/90"
                >
                  <Link href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                    <CalendarCheck className="mr-2 h-4 w-4" />
                    {copyText(site, "behandlinger.usikker.knapp")}
                  </Link>
                </Button>
              )}
              <Button
                size="lg"
                variant="outline"
                asChild
                className="tracking-wider uppercase text-sm px-7 border-footer-foreground/40 bg-transparent text-footer-foreground hover:bg-footer-foreground/10 hover:text-footer-foreground"
              >
                <Link href="/kontakt">Kontakt oss</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default visitorPage(TreatmentsPage);
export const generateMetadata = visitorMetadata(pageMetadata);
