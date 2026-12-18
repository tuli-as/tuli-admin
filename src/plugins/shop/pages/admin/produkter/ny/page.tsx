import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminBrands, listAdminCategories } from "../../../../api/admin-products";
import ProductForm from "../ProductForm";
import { productFieldLabels } from "@/lib/tenant/words";
import { getSite } from "@/lib/tenant/context";

export const metadata = { title: "Nytt produkt" };

export default async function NewProductPage() {
  await requireAdminPage();
  const [brands, categories] = await Promise.all([listAdminBrands(), listAdminCategories()]);

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/produkter" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Alle produkter
      </Link>
      <h1 className="mb-6 text-3xl md:text-4xl">Nytt produkt</h1>
      <ProductForm
        fieldLabels={productFieldLabels(await getSite())}
        brands={brands}
        categories={categories}
        initial={{
          name: "",
          slug: "",
          brandSlug: "",
          categorySlug: "",
          price: "",
          compareAtPrice: "",
          stock: "",
          weight: "",
          length: "",
          width: "",
          height: "",
          inStock: true,
          published: true,
          featured: false,
          vatRate: 25,
          shortDescription: "",
          description: "",
          ingredients: "",
          howToUse: "",
          images: [],
          variants: [],
          tagline: "",
          badge: [],
          facts: [],
          color: "#F7F1E3",
          inkColor: "#1F1410",
          showcase: false,
        }}
      />
    </div>
  );
}
