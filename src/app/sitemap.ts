import type { MetadataRoute } from "next";
import { getBrands, getCategories, getProducts } from "@/plugins/shop/api/catalog";
import { listPublishedArticles } from "@/plugins/blog/api/articles";
import { listPublishedPages } from "@/plugins/pages/api/pages";
import { getTreatmentGroups } from "@/lib/treatments";
import { headers } from "next/headers";
import { getTenant } from "@/lib/tenant/context";
import { siteStatus } from "@/lib/tenant/site-status";
import { isAppHost } from "@/lib/tenant/hosts";
import { normalizeHost } from "@/lib/tenant/registry";
import { appSitemap } from "@/lib/docs/crawl";

// Per business, from its own address (the host decides the business, so this is not built ahead of time)
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // app.tuli.no is the platform itself, not a business: the pages of its documentation
  if (isAppHost(normalizeHost((await headers()).get("host") ?? ""))) return appSitemap();

  const tenant = await getTenant();
  // Not published, or closed: no pages to find, and the addresses themselves would tell what is coming
  if (siteStatus(tenant) !== "apen") return [];
  const baseUrl = tenant.settings.siteUrl;

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/behandlinger`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/produkter`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/om-oss`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/kontakt`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/gavekort`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/kundeklubb`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/kampanjer/behandlinger`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/frakt-og-retur`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/personvern`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/salgsbetingelser`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/blogg`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.5 },
  ];

  // Pages that belong to a module are only listed when the business has it switched on
  const on = tenant.modules;
  const moduleOf: Record<string, boolean | undefined> = {
    "/behandlinger": on.treatments,
    "/kampanjer/behandlinger": on.treatments && on.campaigns,
    "/gavekort": on.giftCards,
    "/kundeklubb": on.club,
    "/blogg": on.blog,
    "/produkter": on.shop,
    "/om-oss": on.about !== false,
  };
  const listedStatic = staticPages.filter((p) => {
    const path = p.url.slice(baseUrl.length);
    return path in moduleOf ? Boolean(moduleOf[path]) : true;
  });

  // Dynamic product pages
  let productPages: MetadataRoute.Sitemap = [];
  let categoryPages: MetadataRoute.Sitemap = [];
  let brandPages: MetadataRoute.Sitemap = [];

  if (on.shop) try {
    const products = await getProducts();
    productPages = products.map((product) => ({
      url: `${baseUrl}/produkter/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));

    const categories = await getCategories();
    categoryPages = categories.map((cat) => ({
      url: `${baseUrl}/kategorier/${cat.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

    const brands = await getBrands();
    brandPages = brands.map((brand) => ({
      url: `${baseUrl}/merker/${brand.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));
  } catch (error) {
    // The rest of the sitemap is still useful if the catalog cannot be read
    console.error("[sitemap] could not load the catalog", error);
  }

  const articlePages: MetadataRoute.Sitemap = (on.blog ? await listPublishedArticles() : []).map((a) => ({
    url: `${baseUrl}/blogg/${a.slug}`,
    lastModified: new Date(a.updatedAt),
    changeFrequency: "monthly" as const,
    priority: 0.4,
  }));

  const treatmentPages: MetadataRoute.Sitemap = (on.treatments ? await getTreatmentGroups() : []).flatMap((g) =>
    g.treatments.map((t) => ({
      url: `${baseUrl}/behandlinger/${t.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    }))
  );

  const customPages: MetadataRoute.Sitemap = (on.pages ? await listPublishedPages() : []).map((p) => ({
    url: `${baseUrl}/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: "monthly" as const,
    priority: 0.4,
  }));

  return [...listedStatic, ...treatmentPages, ...productPages, ...categoryPages, ...brandPages, ...articlePages, ...customPages];
}
