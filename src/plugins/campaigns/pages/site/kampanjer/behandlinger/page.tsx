import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import TreatmentCampaignCard from "@/components/campaigns/TreatmentCampaignCard";
import { activeTreatmentCampaigns } from "../../../../api/campaigns";
import { getSite, getTenant } from "@/lib/tenant/context";
import { wordsFor } from "@/lib/tenant/words";
import { copyText } from "@/lib/tenant/copy";
import { siteConstants } from "@/lib/tenant/site-constants";


export async function generateMetadata(): Promise<Metadata> {
  const [site, { BRAND_NAME }] = await Promise.all([getSite(), siteConstants()]);
  return {
  title: `Kampanjer på ${wordsFor(site).services}`,
  description: copyText(site, "kampanjer.description", { brand: BRAND_NAME }),
  alternates: { canonical: "/kampanjer/behandlinger" },
  };
}

export default async function TreatmentCampaignsPage() {
  const [campaigns, site, { modules }] = await Promise.all([activeTreatmentCampaigns(), getSite(), getTenant()]);
  // A business that chose its trade at sign-up: its own words, and links only to what is switched on
  // (simulering 2026-11-29: no «Bli medlem» or «Til nettbutikken» without them). One without an industry as before.
  const chosen = Boolean(site.industry);
  const w = wordsFor(site);
  const club = !chosen || Boolean(modules.club);
  const shop = !chosen || Boolean(modules.shop);

  return (
    <div className="container mx-auto px-4 py-10 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Kampanjer</p>
        <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight text-balance">{w.Services} på kampanje</h1>
        <p className="mt-4 max-w-2xl text-lg text-foreground/75 leading-relaxed">
          {copyText(site, "kampanjer.intro")}
        </p>

        {campaigns.length > 0 ? (
          <ul className="mt-10 grid gap-4 md:grid-cols-2">
            {campaigns.map((c) => (
              <li key={c.id}>
                <TreatmentCampaignCard campaign={c} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-10 rounded-3xl border bg-card px-6 py-14 text-center">
            <p className="font-serif text-3xl">Ingen kampanjer akkurat nå</p>
            <p className="mx-auto mt-2 max-w-md text-foreground/70">
              {chosen ? "Nye kampanjer kommer her." : "Medlemmer får beskjed først når nye kampanjer kommer, og har faste rabatter på behandlinger."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {club && (
                <Link href="/kundeklubb" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
                  Bli medlem
                </Link>
              )}
              <Link href="/behandlinger" className="inline-flex h-11 items-center rounded-full border px-5 text-sm font-medium hover:bg-secondary">
                Se alle {w.services}
              </Link>
            </div>
          </div>
        )}

        {shop && (
          <Link href="/produkter" className="mt-10 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
            Til nettbutikken <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}
