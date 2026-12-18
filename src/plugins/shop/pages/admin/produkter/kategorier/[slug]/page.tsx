import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminCategories } from "../../../../../api/admin-products";
import { CategoryForm, DeleteWithMove } from "../../CatalogForms";

export const metadata = { title: "Rediger kategori" };

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requireAdminPage();
  const { slug } = await params;
  const categories = await listAdminCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.products)
    .where(eq(schema.products.categorySlug, slug));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/admin/produkter/kategorier"
        className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Kategorier
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl md:text-4xl">{category.name}</h1>
        <a
          href={`/kategorier/${category.slug}`}
          target="_blank"
          className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground"
        >
          Se siden <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <CategoryForm
        initial={{
          slug: category.slug,
          name: category.name,
          group: category.parentCategory,
          description: category.description,
          image: category.image,
        }}
      />
      <DeleteWithMove
        kind="category"
        slug={category.slug}
        name={category.name}
        productCount={n}
        options={categories
          .filter((c) => c.slug !== slug)
          .map((c) => ({
            slug: c.slug,
            name: c.parentCategory
              ? `${c.parentCategory} · ${c.name}`
              : `${c.name} (egen fane)`,
          }))}
      />
    </div>
  );
}
