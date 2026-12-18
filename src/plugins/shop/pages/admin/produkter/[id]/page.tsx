import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getAdminProduct, listAdminBrands, listAdminCategories } from "../../../../api/admin-products";
import { oreToKronerInput } from "@/lib/admin/money";
import ProductForm from "../ProductForm";
import DeleteProductButton from "../DeleteProductButton";
import { productFieldLabels } from "@/lib/tenant/words";
import { getSite } from "@/lib/tenant/context";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ny?: string }>;
}

export async function generateMetadata({ params }: Props) {
  const product = await getAdminProduct(Number((await params).id));
  return { title: product?.name ?? "Produkt" };
}

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdminPage();
  const [{ id }, { ny }] = await Promise.all([params, searchParams]);
  const [product, brands, categories] = await Promise.all([
    getAdminProduct(Number(id)),
    listAdminBrands(),
    listAdminCategories(),
  ]);
  if (!product) notFound();

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin/produkter" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Alle produkter
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl md:text-4xl text-balance">{product.name}</h1>
        <DeleteProductButton id={product.id} name={product.name} />
      </div>

      <ProductForm
        fieldLabels={productFieldLabels(await getSite())}
        justCreated={ny === "1"}
        brands={brands}
        categories={categories}
        initial={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          brandSlug: product.brandSlug ?? "",
          categorySlug: product.categorySlug ?? "",
          price: oreToKronerInput(product.priceOre),
          compareAtPrice: oreToKronerInput(product.compareAtPriceOre),
          stock: product.stock == null ? "" : String(product.stock),
          weight: product.weightGrams == null ? "" : String(product.weightGrams),
          length: product.lengthCm == null ? "" : String(product.lengthCm),
          width: product.widthCm == null ? "" : String(product.widthCm),
          height: product.heightCm == null ? "" : String(product.heightCm),
          inStock: product.inStock,
          published: product.published,
          featured: product.featured,
          vatRate: product.vatRate,
          shortDescription: product.shortDescription,
          description: product.description,
          ingredients: product.ingredients,
          howToUse: product.howToUse,
          images: product.images,
          variants: product.variants.map((v) => ({
            id: v.id,
            name: v.name,
            price: oreToKronerInput(v.priceOre),
            compareAtPrice: oreToKronerInput(v.compareAtPriceOre),
            stock: v.stock == null ? "" : String(v.stock),
            weight: v.weightGrams == null ? "" : String(v.weightGrams),
            inStock: v.inStock,
          })),
          tagline: product.tagline,
          badge: product.badge,
          facts: product.facts,
          color: product.color,
          inkColor: product.inkColor,
          showcase: product.showInSorts,
        }}
      />
    </div>
  );
}
