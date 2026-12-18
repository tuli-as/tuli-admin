import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { treatmentToForm } from "@/lib/admin/treatment-form";
import { listTreatmentsForAdmin } from "@/lib/treatments";
import TreatmentForm from "../TreatmentForm";
import DeleteTreatmentButton from "./DeleteTreatmentButton";
import { getWords } from "@/lib/tenant/get-words";
import { getSite } from "@/lib/tenant/context";
import { serviceFormFor } from "@/lib/tenant/words";

export async function generateMetadata() {
  return { title: `Rediger ${(await getWords()).service}` };
}
export const dynamic = "force-dynamic";

export default async function EditTreatmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const [w, site] = await Promise.all([getWords(), getSite()]);
  const { id } = await params;
  const { categories, groups } = await listTreatmentsForAdmin();
  const group = groups.find((g) => g.treatments.some((t) => t.id === Number(id)));
  const treatment = group?.treatments.find((t) => t.id === Number(id));
  if (!group || !treatment) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/behandlinger" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {w.Services}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">{treatment.name}</h1>
        {treatment.published && (
          <a href={`/behandlinger/${treatment.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
            Se siden <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
      </div>
      <TreatmentForm initial={treatmentToForm(treatment, group.slug)} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} words={w} form={serviceFormFor(site)} />
      <div className="mt-6">
        <DeleteTreatmentButton id={treatment.id!} name={treatment.name} />
      </div>
    </div>
  );
}
