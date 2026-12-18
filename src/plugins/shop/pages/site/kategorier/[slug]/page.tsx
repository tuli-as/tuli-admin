import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ShopListing from "../../../../components/ShopListing";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { getBrands, getCategories, getCategoryBySlug, getProductsByCategory } from "../../../../api/catalog";
import { groupForCategory, type ShopParams } from "../../../../shared/filter";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";
import { siteConstants } from "@/lib/tenant/site-constants";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ShopParams>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Kategori ikke funnet" };
  return {
    title: category.name,
    description: category.description || copyText(await getSite(), "kategori.description", { category: category.name, brand: (await siteConstants()).BRAND_NAME }),
    alternates: { canonical: `/kategorier/${slug}` },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, filters] = await Promise.all([params, searchParams]);
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const [categoryProducts, categories, brands] = await Promise.all([
    getProductsByCategory(slug),
    getCategories(),
    getBrands(),
  ]);
  const group = groupForCategory(category);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: "Nettbutikk", href: "/produkter" },
          { name: category.name, href: `/kategorier/${category.slug}` },
        ]}
      />
      <ShopListing
        eyebrow={group ? `Nettbutikk · ${group.name}` : "Nettbutikk"}
        title={category.name}
        description={category.description || undefined}
        products={categoryProducts}
        categories={categories}
        brands={brands}
        // The group filter does not apply inside a category; its own group is shown as active
        params={{ ...filters, gruppe: undefined }}
        fixedGroup={group?.slug}
        activeCategory={slug}
        emptyResetHref={`/kategorier/${slug}`}
      />
    </>
  );
}
