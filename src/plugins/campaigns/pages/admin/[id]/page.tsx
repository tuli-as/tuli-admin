import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { campaignKinds, campaignToForm, productOptions, saleTargets } from "../../../lib/campaign-form";
import { getTenant } from "@/lib/tenant/context";
import { treatmentOptions } from "@/lib/treatments";
import CampaignForm from "../CampaignForm";
import { deleteCampaign } from "../actions";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Rediger kampanje" };

export default async function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const [campaign] = Number.isInteger(Number(id))
    ? await getDb().select().from(schema.campaigns).where(eq(schema.campaigns.id, Number(id)))
    : [];
  if (!campaign) notFound();
  const [tenant, targets] = await Promise.all([getTenant(), saleTargets()]);
  const kinds = campaignKinds(tenant.modules);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/admin/kampanjer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kampanjer
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Rediger kampanje</h1>
      <CampaignForm initial={campaignToForm(campaign)} kinds={kinds} categories={targets.categories} brands={targets.brands} treatments={await treatmentOptions()} products={await productOptions()} words={await getWords()} />
      <form action={deleteCampaign} className="mt-4">
        <input type="hidden" name="id" value={campaign.id} />
        <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
          <Trash2 className="h-4 w-4" aria-hidden /> Slett kampanje
        </button>
      </form>
    </div>
  );
}
