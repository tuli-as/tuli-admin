import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { campaignKinds, emptyCampaign, productOptions, saleTargets } from "../../../lib/campaign-form";
import { getTenant } from "@/lib/tenant/context";
import { treatmentOptions } from "@/lib/treatments";
import CampaignForm from "../CampaignForm";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Ny kampanje" };

export default async function NewCampaignPage() {
  await requireAdminPage();
  const [tenant, targets] = await Promise.all([getTenant(), saleTargets()]);
  const kinds = campaignKinds(tenant.modules);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin/kampanjer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kampanjer
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Ny kampanje</h1>
      <CampaignForm initial={{ ...emptyCampaign, kind: kinds[0] ?? emptyCampaign.kind }} kinds={kinds} categories={targets.categories} brands={targets.brands} treatments={await treatmentOptions()} products={await productOptions()} words={await getWords()} />
    </div>
  );
}
