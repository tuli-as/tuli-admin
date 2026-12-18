import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSite, getTenant } from "@/lib/tenant/context";

// /kampanjer itself (simulering 2026-11-29, F15: an empty page, only the header and the footer). The
// campaigns are on /kampanjer/behandlinger, so a business with services goes there; one without has a
// short line and the way on, as the other function pages without content. A business without an
// industry (set up by Tuli) answers 404, as the address did before.

export const metadata: Metadata = { title: "Kampanjer", robots: { index: false, follow: true } };

export default async function CampaignsPage() {
  const [site, { modules }] = await Promise.all([getSite(), getTenant()]);
  if (!site.industry) notFound();
  if (modules.treatments) redirect("/kampanjer/behandlinger");
  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-foreground/60">Kampanjer</p>
        <h1 className="mb-8 font-serif text-5xl font-normal tracking-tight">Kampanjer</h1>
        <p className="text-foreground/70">Ingen kampanjer akkurat nå. Ta gjerne en titt igjen senere.</p>
        <Link href={modules.shop ? "/produkter" : "/"} className="mt-6 inline-flex text-sm font-medium underline underline-offset-4">
          {modules.shop ? "Til nettbutikken" : "Til forsiden"}
        </Link>
      </div>
    </div>
  );
}
