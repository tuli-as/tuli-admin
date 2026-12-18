import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ShopListing from "../../../../components/ShopListing";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { getBrandBySlug, getBrands, getCategories, getProductsByBrand } from "../../../../api/catalog";
import type { ShopParams } from "../../../../shared/filter";
import { siteConstants } from "@/lib/tenant/site-constants";
import { freeShippingSentence } from "@/lib/tenant/site-text";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ShopParams>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getBrandBySlug(slug);
  if (!brand) return { title: "Merke ikke funnet" };
  const { BRAND_NAME, FREE_SHIPPING_THRESHOLD } = await siteConstants();
  return {
    title: brand.name,
    description: brand.description || `Kjøp ${brand.name} hos ${BRAND_NAME} – profesjonell hudpleie.${freeShippingSentence(FREE_SHIPPING_THRESHOLD)}`,
    alternates: { canonical: `/merker/${slug}` },
  };
}

export default async function BrandPage({ params, searchParams }: Props) {
  const [{ slug }, filters] = await Promise.all([params, searchParams]);
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();

  const [brandProducts, categories, brands] = await Promise.all([
    getProductsByBrand(slug),
    getCategories(),
    getBrands(),
  ]);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: "Nettbutikk", href: "/produkter" },
          { name: brand.name, href: `/merker/${brand.slug}` },
        ]}
      />
      <ShopListing
        eyebrow="Merke"
        title={brand.name}
        description={brand.description || undefined}
        products={brandProducts}
        categories={categories}
        brands={brands}
        params={{ ...filters, merke: undefined }}
        showBrandFilter={false}
        emptyResetHref={`/merker/${slug}`}
      />
    </>
  );
}
