import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { BrandForm } from "../../CatalogForms";

export const metadata = { title: "Nytt merke" };

export default async function NewBrandPage() {
  await requireAdminPage();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/produkter/merker" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Merker
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Nytt merke</h1>
      <BrandForm initial={{ name: "", description: "", logo: "" }} />
    </div>
  );
}
