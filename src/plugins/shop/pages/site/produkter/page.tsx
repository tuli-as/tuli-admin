import type { Metadata } from "next";
import ShopListing from "../../../components/ShopListing";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { getBrands, getCategories, getProducts } from "../../../api/catalog";
import type { ShopParams } from "../../../shared/filter";
import { siteConstants } from "@/lib/tenant/site-constants";
import { freeShippingSentence } from "@/lib/tenant/site-text";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";

export async function generateMetadata(): Promise<Metadata> {
  const [{ FREE_SHIPPING_THRESHOLD, BRAND_NAME }, site] = await Promise.all([siteConstants(), getSite()]);
  return {
    title: "Nettbutikk",
    description: `${copyText(site, "produkter.description", { brand: BRAND_NAME })}${freeShippingSentence(FREE_SHIPPING_THRESHOLD)}`,
    alternates: { canonical: "/produkter" },
  };
}

interface Props {
  searchParams: Promise<ShopParams>;
}

export default async function ProductsPage({ searchParams }: Props) {
  const params = await searchParams;
  const [products, categories, brands, { BRAND_NAME, FREE_SHIPPING_THRESHOLD }, site] = await Promise.all([getProducts(), getCategories(), getBrands(), siteConstants(), getSite()]);
  // The business's own heading and words (ShopLook, copy «produkter.intro», Ryan 2026-11-26)
  const intro = site.shopLook?.intro ?? copyText(site, "produkter.intro");
  const shipping = FREE_SHIPPING_THRESHOLD != null ? `Gratis frakt over ${FREE_SHIPPING_THRESHOLD} kr.` : "";

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: "Nettbutikk", href: "/produkter" },
        ]}
      />
      <ShopListing
        // «Nora Nettbutikk» is not «Nora Nettbutikk nettbutikk» (simulering 2026-11-29, V16)
        eyebrow={/nettbutikk/i.test(BRAND_NAME) ? BRAND_NAME : `${BRAND_NAME} nettbutikk`}
        products={products}
        categories={categories}
        brands={brands}
        params={params}
        groupsInPlace
        title={site.shopLook?.title}
        description={[intro, site.shopLook?.intro ? "" : shipping].filter(Boolean).join(" ")}
        emptyResetHref="/produkter"
      />
    </>
  );
}
