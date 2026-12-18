import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronDown, Clock, MessageCircle, RotateCcw, Truck } from "lucide-react";
import ProductGallery from "@/components/product/ProductGallery";
import ProductPurchase from "@/components/product/ProductPurchase";
import ProductCard from "@/components/product/ProductCard";
import { toCardProduct } from "../../../../shared/product-card";
import { ProductJsonLd, BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import Image from "next/image";
import Sticker from "@/components/product/Sticker";
import { getProductBySlug, getProductSlugs, getProducts, getProductsByCategory } from "../../../../api/catalog";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite, getTenant } from "@/lib/tenant/context";
import { cn, formatPrice } from "@/lib/utils";
// Built ahead of time without a request: the business comes from [tenant]
import { staticSlugs } from "@/lib/tenant/prebuild";
import { externalLinkProps } from "@/lib/utils";
import { productFieldLabels } from "@/lib/tenant/words";

interface Props {
  params: Promise<{ slug: string }>;
}

// Pages are prebuilt, then refreshed from the database at most every 5 minutes

export async function generateStaticParams({ params }: { params: { tenant: string } }) {
  return (await staticSlugs(params.tenant, getProductSlugs)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Produkt ikke funnet" };

  const description = product.seoDescription || product.shortDescription;
  return {
    title: product.seoTitle || product.name,
    description,
    alternates: { canonical: `/produkter/${slug}` },
    openGraph: {
      title: product.seoTitle || product.name,
      description,
      images: product.images[0] ? [product.images[0]] : [],
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const [{ BOOKING_URL, FREE_SHIPPING_THRESHOLD, SITE_URL }, site, { modules }] = await Promise.all([siteConstants(), getSite(), getTenant()]);
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  // How the business shows its products (ShopLook, Ryan 2026-11-26: a customer's, for everyone)
  const look = site.shopLook ?? {};
  const stage = look.colours ? { color: product.color, ink: product.inkColor } : null;
  // The layout «Luftig» (SiteDesign.layout): no sticker on the picture, and the next product across the
  // page. With a place of its own (ShopLook.crumb) the way back is over the name, not over the picture
  const airy = site.design?.layout === "luftig";
  const crumb = look.crumb;

  const [related, all] = await Promise.all([
    look.next ? Promise.resolve([]) : getProductsByCategory(product.categorySlug).then((list) => list.filter((p) => p.id !== product.id).slice(0, 4)),
    look.next ? getProducts() : Promise.resolve([]),
  ]);
  // «Neste»: the one after it in the shop's order, round to the first
  const at = all.findIndex((p) => p.id === product.id);
  const next = at >= 0 && all.length > 1 ? all[(at + 1) % all.length] : null;

  // «Ingredienser» for skincare and honey, neutral words for the others (words.ts)
  const labels = productFieldLabels(await getSite());
  // Only show the detail sections that have content
  const details = [
    { title: "Beskrivelse", body: product.description },
    { title: labels.ingredients, body: product.ingredients },
    { title: labels.howToUse, body: product.howToUse },
  ].filter((d) => d.body.trim());
  // The business's own facts on every product, after the ingredients, as a table instead of the sections
  const table = look.details?.length
    ? [...(product.ingredients.trim() ? [{ label: labels.ingredients, value: product.ingredients }] : []), ...(product.howToUse.trim() ? [{ label: labels.howToUse, value: product.howToUse }] : []), ...look.details]
    : null;
  const text = product.description.trim() || look.productText?.trim() || "";
  // The promises: the business's own, or the standard ones
  const promises: { icon: typeof Truck; text: React.ReactNode }[] = look.promises
    ? look.promises.filter((p) => p.trim()).map((p) => ({ icon: Truck, text: p }))
    : [
        ...(FREE_SHIPPING_THRESHOLD != null ? [{ icon: Truck, text: `Gratis frakt ved kjøp over ${FREE_SHIPPING_THRESHOLD} kr` }] : []),
        { icon: Clock, text: "Levering på 2–7 dager til et hentested nær deg" },
        { icon: RotateCcw, text: "14 dagers angrerett på uåpnede produkter" },
        ...(BOOKING_URL && (modules.booking || modules.treatments)
          ? [
              {
                icon: MessageCircle,
                text: (
                  <span>
                    Usikker på hva som passer deg?{" "}
                    <Link href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)} className="underline underline-offset-2">
                      Bestill en konsultasjon
                    </Link>
                  </span>
                ),
              },
            ]
          : []),
      ];

  const productUrl = `${SITE_URL}/produkter/${product.slug}`;

  return (
    <>
      <ProductJsonLd product={product} url={productUrl} />
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: "Nettbutikk", href: "/produkter" },
          ...(product.categorySlug
            ? [{ name: product.category, href: `/kategorier/${product.categorySlug}` }]
            : []),
          { name: product.name, href: `/produkter/${product.slug}` },
        ]}
      />

      <div className="container mx-auto px-4 pt-6 pb-16 md:pt-10 md:pb-24">
        <nav aria-label="Brødsmuler" className={crumb ? "sr-only" : "mb-6 flex flex-wrap items-center gap-2 text-sm text-foreground/65"}>
          <Link href="/produkter" className="hover:text-foreground">
            Nettbutikk
          </Link>
          {product.categorySlug && (
            <>
              <span aria-hidden>/</span>
              <Link href={`/kategorier/${product.categorySlug}`} className="hover:text-foreground">
                {product.category}
              </Link>
            </>
          )}
        </nav>

        <div className="grid gap-8 md:grid-cols-2 lg:gap-16">
          <div className="relative">
            {stage && !airy && <Sticker lines={product.badge} color={stage.color} ink={stage.ink} className="-right-3 -top-3 z-10 w-28 text-lg md:w-36 md:text-2xl" />}
            <ProductGallery images={product.images} productName={product.name} background={stage?.color} />
          </div>

          <div className={cn("md:pt-2", airy && "luftig-info")}>
            {crumb && (
              <p className={airy ? "luftig-smuler" : "mb-4 text-sm text-foreground/65"}>
                <Link href={crumb.href} className="hover:text-foreground">
                  {crumb.label}
                </Link>{" "}
                / {product.name}
              </p>
            )}
            {product.brand && (
              <Link
                href={`/merker/${product.brandSlug}`}
                className="text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
              >
                {product.brand}
              </Link>
            )}
            <h1 className="mt-2 font-serif font-normal text-4xl md:text-5xl tracking-tight text-balance">
              {product.name}
            </h1>
            {/* A short line under the name, in its colour (Ryan 2026-11-26) */}
            {product.tagline && (
              <p className="mt-2 font-serif text-xl italic md:text-2xl" style={stage ? { color: stage.ink } : undefined}>
                {product.tagline}
              </p>
            )}
            {product.facts.length > 0 && (
              <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-[15px]">
                {product.facts.map((f) => (
                  <div key={f.label} className="contents">
                    <dt className="pt-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-foreground/60">{f.label}</dt>
                    <dd className="text-foreground/85">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {product.shortDescription && (
              <p className="mt-4 text-foreground/75 leading-relaxed">{product.shortDescription}</p>
            )}
            {table && text && <p className="mt-6 whitespace-pre-line leading-relaxed text-foreground/80">{text}</p>}
            {/* The sizes with their prices, as on the cards (ShopLook.buyOnCard) */}
            {look.buyOnCard && (product.variants.length > 0 || product.onRequest.length > 0) && (
              <dl className="mt-8 divide-y border-y text-sm">
                {product.variants.map((v) => (
                  <div key={v.id} className="flex justify-between gap-3 py-2.5">
                    <dt className="text-foreground/70">{v.name}</dt>
                    <dd className="font-semibold tabular-nums">{v.inStock ? formatPrice(v.price) : "Utsolgt"}</dd>
                  </div>
                ))}
                {product.onRequest.map((name) => (
                  <div key={name} className="flex justify-between gap-3 py-2.5">
                    <dt className="text-foreground/70">{name}</dt>
                    <dd className="text-foreground/70">På forespørsel</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-8">
              <ProductPurchase product={product} compact={Boolean(look.buyOnCard)} />
            </div>

            {promises.length > 0 && (
              <ul className="mt-8 space-y-3 rounded-2xl bg-secondary p-5 text-sm">
                {promises.map((p, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <p.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    {p.text}
                  </li>
                ))}
              </ul>
            )}

            {table ? (
              <dl className="mt-8 divide-y border-y text-[15px]">
                {table.map((f) => (
                  <div key={f.label} className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-6 py-3.5">
                    <dt className="text-foreground/60">{f.label}</dt>
                    <dd className="whitespace-pre-line">{f.value}</dd>
                  </div>
                ))}
              </dl>
            ) : details.length > 0 && (
              <div className="mt-8 border-t">
                {details.map((detail, i) => (
                  <details key={detail.title} open={i === 0} className="group border-b">
                    <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-medium [&::-webkit-details-marker]:hidden">
                      {detail.title}
                      <ChevronDown className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className="whitespace-pre-line pb-5 text-[15px] leading-relaxed text-foreground/80">{detail.body}</p>
                  </details>
                ))}
              </div>
            )}
            {look.fine && <p className="mt-5 text-sm text-foreground/60">{look.fine}</p>}
          </div>
        </div>

        {/* The next product, in its colour (ShopLook.next, Ryan 2026-11-26) */}
        {next && (
          <Link
            href={`/produkter/${next.slug}`}
            className={cn("kort group mt-16 flex items-center justify-between gap-6 overflow-hidden rounded-3xl px-6 py-8 md:mt-24 md:px-12 md:py-10", airy && "luftig-neste")}
            style={{ background: look.colours ? next.color : "var(--secondary)", color: look.colours ? next.inkColor : undefined, ...(airy ? { "--neste": look.colours ? next.color : "var(--secondary)" } : {}) } as React.CSSProperties}
          >
            <span>
              <span className="block text-xs font-semibold uppercase tracking-[0.14em] opacity-75">{look.nextLabel ?? "Neste"}</span>
              <span className="mt-2 block font-serif text-4xl md:text-5xl">{next.name}</span>
            </span>
            {next.images[0] && <Image src={next.images[0]} alt="" width={180} height={180} sizes="180px" className="h-28 w-28 rounded-2xl object-cover transition-transform group-hover:scale-105 md:h-40 md:w-40" />}
          </Link>
        )}

        {related.length > 0 && (
          <section className="mt-16 md:mt-24" aria-labelledby="relaterte">
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2 id="relaterte" className="font-serif font-normal text-3xl md:text-4xl">
                Mer fra {product.category.toLowerCase()}
              </h2>
              <Link
                href={`/kategorier/${product.categorySlug}`}
                className="shrink-0 text-sm font-semibold uppercase tracking-[0.12em] text-primary hover:underline underline-offset-4"
              >
                Se alle
              </Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 md:gap-6">
              {related.map((p) => (
                <li key={p.id}>
                  <ProductCard product={toCardProduct(p, look)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
