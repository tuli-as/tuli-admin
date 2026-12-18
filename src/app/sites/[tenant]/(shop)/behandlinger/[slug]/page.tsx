import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  Check,
  Clock,
  Phone,
  Repeat,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import PriceList from "@/components/treatments/PriceList";
import Image from "next/image";
import { findTreatment, getTreatmentGroups, hasFromPrice, lowestPrice } from "@/lib/treatments";
import { categoryTheme } from "@/lib/treatment-theme";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite } from "@/lib/tenant/context";
import { wordsFor } from "@/lib/tenant/words";
import { cn, formatPrice, externalLinkProps } from "@/lib/utils";
// Built ahead of time without a request: the business comes from [tenant]
import { staticSlugs } from "@/lib/tenant/prebuild";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

interface Props {
  params: Promise<{ slug: string }>;
}

// New treatments from the admin are built on first visit; edits show within 5 minutes
export const revalidate = 300;

export async function generateStaticParams({ params }: { params: { tenant: string } }) {
  const slugs = await staticSlugs(params.tenant, async () => (await getTreatmentGroups()).flatMap((g) => g.treatments.map((t) => t.slug)));
  return slugs.map((slug) => ({ slug }));
}

async function pageMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await findTreatment(slug);
  if (!found) return {};
  const { treatment } = found;
  const lead = treatment.detail?.lead || treatment.description;
  return {
    title: `${treatment.name} – pris og informasjon`,
    description: lead,
    alternates: { canonical: `/behandlinger/${slug}` },
    ...(treatment.image && { openGraph: { images: [treatment.image] } }),
  };
}

// Steps shown as a timeline instead of plain sections
const STEP_TITLES = ["Før behandling", "Under behandling", "Etter behandling"];

async function TreatmentPage({ params }: Props) {
  const [{ BOOKING_URL: bookingBase, PHONE }, site] = await Promise.all([siteConstants(), getSite()]);
  // The business's own words (simulering 2026-11-29, F11), and only links with something behind them (F5).
  // Those set up by Tuli (no industry) keep the page as it is.
  const w = wordsFor(site);
  const clinic = w.service === "behandling";
  const chosen = Boolean(site.industry);
  const canBook = Boolean(bookingBase) || !chosen;
  const canCall = Boolean(PHONE.trim()) || !chosen;
  const { slug } = await params;
  const BOOKING_URL = bookingBase === "/bestill" ? `/bestill?behandling=${slug}` : bookingBase;
  const found = await findTreatment(slug);
  if (!found) notFound();

  const { treatment, group } = found;
  const detail = treatment.detail;
  const theme = categoryTheme(group);
  const Icon = theme.icon;

  const facts = [
    { label: clinic ? "Behandlingstid" : "Varighet", value: treatment.duration || detail?.facts.duration, icon: Clock },
    { label: "Bedøvelse", value: detail?.facts.anesthesia, icon: ShieldCheck },
    { label: clinic ? "Antall behandlinger" : "Antall ganger", value: detail?.facts.sessions, icon: Repeat },
    { label: "Nedetid", value: detail?.facts.downtime, icon: CalendarClock },
  ].filter((f) => f.value);

  const sections = detail?.sections ?? [];
  const steps = sections.filter((s) => STEP_TITLES.includes(s.title));
  const otherSections = sections.filter((s) => !STEP_TITLES.includes(s.title));
  const siblings = group.treatments.filter((t) => t.slug !== slug);

  return (
    <div className="pb-16 md:pb-24">
      {/* Header band in the category colour */}
      <header className={cn("border-b", theme.tint, theme.border)}>
        <div className="container mx-auto px-4 pt-8 pb-10 md:pt-12 md:pb-14">
          <div className="mx-auto max-w-6xl">
            <nav aria-label="Brødsmuler" className="mb-6 flex flex-wrap items-center gap-2 text-sm">
              <Link href="/behandlinger" className="inline-flex items-center gap-1.5 text-foreground/70 hover:text-foreground">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {w.Services}
              </Link>
              <span className="text-foreground/40">/</span>
              <Link
                href={`/behandlinger#${group.slug}`}
                className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", theme.soft, theme.text)}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {group.shortName}
              </Link>
            </nav>

            <div className={cn(treatment.image && "grid items-center gap-8 md:grid-cols-[1fr_minmax(0,24rem)] lg:gap-14")}>
            {treatment.image && (
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl shadow-sm md:order-last">
                <Image
                  src={treatment.image}
                  alt={treatment.name}
                  fill
                  priority
                  sizes="(min-width: 768px) 24rem, 92vw"
                  className="object-cover"
                />
              </div>
            )}
            <div>
            <h1 className="font-serif font-normal text-5xl md:text-7xl tracking-tight text-balance mb-5">
              {treatment.name}
            </h1>
            <p className="max-w-2xl text-lg text-foreground/75 leading-relaxed mb-8">
              {detail?.lead || treatment.description}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mb-10">
              {canBook && (
                <Button size="lg" asChild className="tracking-wider uppercase text-sm px-7">
                  <Link href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                    <CalendarCheck className="mr-2 h-4 w-4" />
                    Bestill time
                  </Link>
                </Button>
              )}
              {canCall && (
                <Button size="lg" variant="outline" asChild className="tracking-wider uppercase text-sm px-7 bg-transparent">
                  <a href={`tel:${PHONE.replace(/\s/g, "")}`}>
                    <Phone className="mr-2 h-4 w-4" />
                    {PHONE}
                  </a>
                </Button>
              )}
            </div>
            </div>
            </div>

            {facts.length > 0 && (
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {facts.map((fact) => (
                  <div key={fact.label} className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-black/5">
                    <dt className="flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-muted-foreground">
                      <fact.icon className={cn("h-4 w-4", theme.text)} aria-hidden />
                      {fact.label}
                    </dt>
                    <dd className="mt-2 font-medium leading-snug">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 pt-12 md:pt-16">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_380px] lg:gap-16">
          {/* Content */}
          <div className="min-w-0 space-y-12">
            {detail?.benefits && detail.benefits.length > 0 && (
              <section aria-labelledby="fordeler">
                <h2 id="fordeler" className="font-serif font-normal text-3xl md:text-4xl mb-5">
                  {w.theService.charAt(0).toUpperCase() + w.theService.slice(1)} kan gi
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {detail.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3 rounded-xl border bg-card p-4">
                      <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full", theme.soft, theme.text)}>
                        <Check className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <span className="text-foreground/85">{benefit}</span>
                    </li>
                  ))}
                </ul>
                {detail.suitableFor && (
                  <p className="mt-5 text-foreground/75 leading-relaxed">{detail.suitableFor}</p>
                )}
              </section>
            )}

            {otherSections
              .filter((s) => s.title !== "Resultat")
              .map((section) => (
                <section key={section.title}>
                  <h2 className="font-serif font-normal text-3xl md:text-4xl mb-4">{section.title}</h2>
                  <div className="space-y-4 text-foreground/80 leading-relaxed">
                    {section.paragraphs.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                    {section.bullets && (
                      <ul className="space-y-2">
                        {section.bullets.map((b) => (
                          <li key={b} className="flex gap-3">
                            <span className={cn("mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full", theme.dot)} aria-hidden />
                            {b}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ))}

            {steps.length > 0 && (
              <section aria-labelledby="slik-foregar">
                <h2 id="slik-foregar" className="font-serif font-normal text-3xl md:text-4xl mb-6">
                  Slik foregår det
                </h2>
                <ol className="relative space-y-6 border-l-2 border-dashed border-border pl-8">
                  {steps.map((step, i) => (
                    <li key={step.title} className="relative">
                      <span
                        className={cn(
                          "absolute -left-[51px] top-0 flex h-9 w-9 items-center justify-center rounded-full font-serif text-lg",
                          theme.soft,
                          theme.text
                        )}
                        aria-hidden
                      >
                        {i + 1}
                      </span>
                      <h3 className="font-semibold text-lg mb-2">{step.title}</h3>
                      <div className="space-y-3 text-foreground/80 leading-relaxed">
                        {step.paragraphs.map((p) => (
                          <p key={p}>{p}</p>
                        ))}
                        {step.bullets && (
                          <ul className="space-y-1.5">
                            {step.bullets.map((b) => (
                              <li key={b} className="flex gap-3">
                                <span className={cn("mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full", theme.dot)} aria-hidden />
                                {b}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {otherSections
              .filter((s) => s.title === "Resultat")
              .map((section) => (
                <section key={section.title} className={cn("rounded-2xl border p-6 md:p-8", theme.tint, theme.border)}>
                  <h2 className="font-serif font-normal text-3xl mb-3">{section.title}</h2>
                  <div className="space-y-3 text-foreground/80 leading-relaxed">
                    {section.paragraphs.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
          </div>

          {/* Prices – first on mobile, sticky right column on desktop */}
          <aside className="order-first lg:order-none">
            <div className="lg:sticky lg:top-24 rounded-2xl border bg-card p-6 shadow-sm">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-1">Priser</p>
              <p className="font-serif text-3xl mb-5">
                {hasFromPrice(treatment) && <span className="text-xl text-muted-foreground">fra </span>}
                {formatPrice(lowestPrice(treatment))}
              </p>
              <PriceList groups={treatment.prices} />
              {treatment.note && <p className="mt-4 text-xs text-muted-foreground">{treatment.note}</p>}
              {canBook && (
                <Button size="lg" asChild className="mt-6 w-full tracking-wider uppercase text-sm">
                  <Link href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                    <CalendarCheck className="mr-2 h-4 w-4" />
                    Bestill time
                  </Link>
                </Button>
              )}
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Endelig pris avtales etter konsultasjon.
              </p>
            </div>
          </aside>
        </div>

        {/* Other treatments in the same category */}
        {siblings.length > 0 && (
          <section className="mx-auto mt-16 max-w-6xl md:mt-24" aria-labelledby="flere">
            <h2 id="flere" className="font-serif font-normal text-3xl md:text-4xl mb-6">
              Flere {group.name.toLowerCase()}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {siblings.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/behandlinger/${t.slug}`}
                    className={cn(
                      "group flex h-full items-center justify-between gap-4 rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-md",
                      theme.tint,
                      theme.border
                    )}
                  >
                    <span>
                      <span className="block font-serif text-xl leading-tight">{t.name}</span>
                      <span className="text-sm text-foreground/65">
                        {hasFromPrice(t) && "fra "}
                        {formatPrice(lowestPrice(t))}
                      </span>
                    </span>
                    <ArrowRight className={cn("h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5", theme.text)} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

export default visitorPage(TreatmentPage);
export const generateMetadata = visitorMetadata(pageMetadata);
