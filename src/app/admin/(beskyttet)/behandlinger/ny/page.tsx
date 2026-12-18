import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { emptyTreatment } from "@/lib/admin/treatment-form";
import { listTreatmentsForAdmin } from "@/lib/treatments";
import TreatmentForm from "../TreatmentForm";
import { getWords } from "@/lib/tenant/get-words";
import { getSite } from "@/lib/tenant/context";
import { serviceFormFor } from "@/lib/tenant/words";

export async function generateMetadata() {
  return { title: `Ny ${(await getWords()).service}` };
}
export const dynamic = "force-dynamic";

export default async function NewTreatmentPage({ searchParams }: { searchParams: Promise<{ kategori?: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const form = serviceFormFor(await getSite());
  const [{ kategori }, { categories }] = await Promise.all([searchParams, listTreatmentsForAdmin()]);
  // Outside clinics no steps to start with: «Før behandling» is the clinic's (simulering 2026-11-29, V3)
  const initial = form.clinicFields ? emptyTreatment(kategori ?? "") : { ...emptyTreatment(kategori ?? ""), sections: [] };
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/behandlinger" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {w.Services}
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Ny {w.service}</h1>
      <TreatmentForm initial={initial} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} words={w} form={form} />
    </div>
  );
}
