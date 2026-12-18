import type { Product } from "@/types/product";
import { getSite } from "@/lib/tenant/context";
import { parseAddress } from "@/lib/tenant/types";
import { siteConstants, type SiteConstants } from "@/lib/tenant/site-constants";

// Structured data for Google (schema.org), from the current business's settings.

const logoUrl = (site: SiteConstants) => (site.LOGO.startsWith("http") ? site.LOGO : `${site.SITE_URL}${site.LOGO}`);

function postalAddress(site: SiteConstants) {
  const { street, postcode, city } = parseAddress(site.ADDRESS);
  return { "@type": "PostalAddress", streetAddress: street, addressLocality: city, postalCode: postcode, addressCountry: "NO" };
}

const contactPoint = (site: SiteConstants) => ({
  "@type": "ContactPoint",
  email: site.EMAIL,
  telephone: site.PHONE.replace(/\s/g, ""),
  contactType: "customer service",
  availableLanguage: "Norwegian",
});

const sameAs = (site: SiteConstants) => [site.INSTAGRAM_URL].filter(Boolean);

const Script = ({ data }: { data: unknown }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
);

interface ReviewItem {
  name: string;
  text: string;
  rating: number;
  treatment?: string;
}

interface OrganizationJsonLdProps {
  name?: string;
  url?: string;
  reviews?: ReviewItem[];
}

export async function OrganizationJsonLd({ name, url, reviews }: OrganizationJsonLdProps) {
  const [site, settings] = await Promise.all([siteConstants(), getSite()]);
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: name ?? site.BRAND_NAME,
    ...(settings.schema?.alternateNames?.length ? { alternateName: settings.schema.alternateNames } : {}),
    legalName: site.COMPANY_NAME,
    ...(site.ORG_NUMBER ? { taxID: site.ORG_NUMBER } : {}),
    url: url ?? site.SITE_URL,
    ...(site.LOGO ? { logo: logoUrl(site) } : {}),
    sameAs: sameAs(site),
    address: postalAddress(site),
    contactPoint: contactPoint(site),
  };

  if (reviews?.length) {
    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Math.round(avgRating * 10) / 10,
      bestRating: 5,
      worstRating: 1,
      ratingCount: reviews.length,
    };
    jsonLd.review = reviews.map((r) => ({
      "@type": "Review",
      author: { "@type": "Person", name: r.name },
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      reviewBody: r.text,
    }));
  }

  return <Script data={jsonLd} />;
}

interface LocalBusinessJsonLdProps {
  name?: string;
  url?: string;
}

/** The business as a local business (Google Maps / local search) */
export async function LocalBusinessJsonLd({ name, url }: LocalBusinessJsonLdProps) {
  const [site, settings] = await Promise.all([siteConstants(), getSite()]);
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": settings.schema?.type ?? "LocalBusiness",
    name: name ?? settings.schema?.localName ?? site.BRAND_NAME,
    url: url ?? site.SITE_URL,
    ...(site.LOGO ? { logo: logoUrl(site), image: logoUrl(site) } : {}),
    telephone: site.PHONE.replace(/\s/g, ""),
    email: site.EMAIL,
    address: postalAddress(site),
    sameAs: sameAs(site),
    contactPoint: contactPoint(site),
    ...(site.OPENING_HOURS.length > 0 && { openingHours: site.OPENING_HOURS.map((h) => h.schema) }),
  };
  return <Script data={jsonLd} />;
}

interface FAQJsonLdProps {
  items: { question: string; answer: string }[];
}

export function FAQJsonLd({ items }: FAQJsonLdProps) {
  if (!items.length) return null;
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: items.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      }}
    />
  );
}

interface ProductJsonLdProps {
  product: Product;
  url: string;
}

export async function ProductJsonLd({ product, url }: ProductJsonLdProps) {
  const site = await siteConstants();
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.seoDescription || product.shortDescription,
        image: product.images,
        url,
        brand: { "@type": "Brand", name: product.brand || site.BRAND_NAME },
        offers: {
          "@type": "Offer",
          priceCurrency: "NOK",
          price: product.price,
          availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          url,
          seller: { "@type": "Organization", name: site.BRAND_NAME },
        },
      }}
    />
  );
}

interface BreadcrumbJsonLdProps {
  items: { name: string; href: string }[];
}

export async function BreadcrumbJsonLd({ items }: BreadcrumbJsonLdProps) {
  const site = await siteConstants();
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: `${site.SITE_URL}${item.href}`,
        })),
      }}
    />
  );
}

interface ArticleJsonLdProps {
  article: { slug: string; title: string; excerpt: string; image: string; author: string; publishedAt: string; updatedAt: string };
}

/** Blog post: lets Google show date, author and picture in search results */
export async function ArticleJsonLd({ article }: ArticleJsonLdProps) {
  const site = await siteConstants();
  const url = `${site.SITE_URL}/blogg/${article.slug}`;
  const publisher = { "@type": "Organization", name: site.BRAND_NAME, legalName: site.COMPANY_NAME, ...(site.LOGO ? { logo: { "@type": "ImageObject", url: logoUrl(site) } } : {}) };
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: article.title,
        description: article.excerpt,
        url,
        mainEntityOfPage: url,
        ...(article.image ? { image: [article.image] } : {}),
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "nb-NO",
        author: article.author ? { "@type": "Person", name: article.author } : { "@type": "Organization", name: site.BRAND_NAME },
        publisher,
      }}
    />
  );
}
