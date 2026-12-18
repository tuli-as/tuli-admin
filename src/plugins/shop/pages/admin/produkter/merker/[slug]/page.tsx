import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminBrands } from "../../../../../api/admin-products";
import { BrandForm, DeleteWithMove } from "../../CatalogForms";

export const metadata = { title: "Rediger merke" };

export default async function EditBrandPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdminPage();
  const { slug } = await params;
  const brands = await listAdminBrands();
  const brand = brands.find((b) => b.slug === slug);
  if (!brand) notFound();
  const [{ n }] = await getDb().select({ n: sql<number>`count(*)::int` }).from(schema.products).where(eq(schema.products.brandSlug, slug));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/admin/produkter/merker" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Merker
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">{brand.name}</h1>
        <a href={`/merker/${brand.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          Se siden <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <BrandForm initial={{ slug: brand.slug, name: brand.name, description: brand.description, logo: brand.logo }} />
      <DeleteWithMove
        kind="brand"
        slug={brand.slug}
        name={brand.name}
        productCount={n}
        options={brands.filter((b) => b.slug !== slug).map((b) => ({ slug: b.slug, name: b.name }))}
      />
    </div>
  );
}
