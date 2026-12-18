import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Sparkles } from "lucide-react";
import { formatCampaignDate, type Campaign } from "@/plugins/campaigns/api/campaigns";
import { findTreatment } from "@/lib/treatments";
import { categoryTheme } from "@/lib/treatment-theme";
import { siteConstants } from "@/lib/tenant/site-constants";
import { cn, formatPrice, externalLinkProps } from "@/lib/utils";

export default async function TreatmentCampaignCard({ campaign }: { campaign: Campaign }) {
  const { BOOKING_URL: bookingBase } = await siteConstants();
  const found = campaign.treatmentSlug ? await findTreatment(campaign.treatmentSlug) : null;
  const BOOKING_URL = bookingBase === "/bestill" && found ? `/bestill?behandling=${found.treatment.slug}` : bookingBase;
  const theme = found ? categoryTheme(found.group) : null;
  const Icon = theme?.icon ?? Sparkles;

  return (
    <article
      id={`kampanje-${campaign.id}`}
      className={cn("flex h-full scroll-mt-28 flex-col rounded-3xl border p-6 md:p-7", theme ? [theme.tint, theme.border] : "bg-card")}
    >
      {campaign.image && (
        <div className="relative -mx-2 -mt-2 mb-5 aspect-[16/9] overflow-hidden rounded-2xl md:-mx-3 md:-mt-3">
          <Image src={campaign.image} alt="" fill sizes="(min-width: 768px) 560px, 92vw" className="object-cover" />
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <span className={cn("inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em]", theme?.text ?? "text-muted-foreground")}>
          <span className={cn("flex h-8 w-8 items-center justify-center rounded-full", theme?.soft ?? "bg-secondary")}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          {found?.group.shortName ?? "Kampanje"}
        </span>
        {campaign.badge && (
          <span className="rounded-full bg-footer px-3 py-1 text-sm font-medium text-footer-foreground">{campaign.badge}</span>
        )}
      </div>

      <h2 className="mt-5 font-serif text-3xl leading-tight md:text-4xl">{campaign.title}</h2>
      {found && <p className="mt-1 text-sm text-foreground/65">{found.treatment.name}</p>}
      {campaign.description && <p className="mt-3 text-foreground/80 leading-relaxed">{campaign.description}</p>}

      <div className="mt-auto pt-6">
        {campaign.priceOre != null && (
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-serif text-3xl tabular-nums">{formatPrice(campaign.priceOre / 100)}</span>
            {campaign.compareAtPriceOre != null && campaign.compareAtPriceOre > campaign.priceOre && (
              <span className="text-foreground/55 line-through tabular-nums">{formatPrice(campaign.compareAtPriceOre / 100)}</span>
            )}
          </p>
        )}
        {campaign.endsOn && <p className="mt-1 text-sm text-foreground/65">Gjelder til og med {formatCampaignDate(campaign.endsOn)}</p>}

        <div className="mt-5 flex flex-wrap gap-2">
          <a
            href={BOOKING_URL}
            {...externalLinkProps(BOOKING_URL)}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden /> Bestill time
          </a>
          {found && (
            <Link
              href={`/behandlinger/${found.treatment.slug}`}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border bg-background/60 px-5 text-sm font-medium hover:bg-background"
            >
              Om behandlingen <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
