import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { CategoryForm } from "../../CatalogForms";

export const metadata = { title: "Ny kategori" };

export default async function NewCategoryPage() {
  await requireAdminPage();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/produkter/kategorier" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kategorier
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Ny kategori</h1>
      <CategoryForm initial={{ name: "", group: "", description: "", image: "" }} />
    </div>
  );
}
