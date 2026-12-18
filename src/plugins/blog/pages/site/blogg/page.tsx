import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listPublishedArticles, type Article } from "../../../api/articles";
import { readingMinutes } from "@/lib/article-html";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";
import { siteConstants } from "@/lib/tenant/site-constants";

export async function generateMetadata(): Promise<Metadata> {
  const [site, { BRAND_NAME }] = await Promise.all([getSite(), siteConstants()]);
  return {
    title: copyText(site, "blogg.title", { brand: BRAND_NAME }),
    description: copyText(site, "blogg.description", { brand: BRAND_NAME }),
    alternates: { canonical: "/blogg" },
  };
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

function Meta({ article }: { article: Article }) {
  return (
    <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
      <time dateTime={article.publishedAt}>{dateFormat.format(new Date(article.publishedAt))}</time>
      <span aria-hidden> · </span>
      {readingMinutes(article.body)} min lesing
    </p>
  );
}

export default async function ArticlesPage() {
  const [site, { BRAND_NAME }] = await Promise.all([getSite(), siteConstants()]);
  const [featured, ...rest] = await listPublishedArticles();

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <BreadcrumbJsonLd items={[{ name: "Hjem", href: "/" }, { name: "Blogg", href: "/blogg" }]} />
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">{copyText(site, "blogg.eyebrow")}</p>
        <h1 className="font-serif text-5xl font-normal tracking-tight md:text-6xl">Blogg</h1>
        <p className="mt-3 max-w-xl text-foreground/70">{copyText(site, "blogg.intro", { brand: BRAND_NAME })}</p>

        {!featured && <p className="mt-12 text-foreground/70">Ingen innlegg ennå.</p>}

        {featured && (
          <Link href={`/blogg/${featured.slug}`} className="group mt-10 grid overflow-hidden rounded-3xl border bg-card shadow-sm md:grid-cols-2">
            <div className="relative aspect-[4/3] bg-secondary md:aspect-auto md:min-h-[22rem]">
              {featured.image && (
                <Image
                  src={featured.image}
                  alt=""
                  fill
                  priority
                  sizes="(min-width: 768px) 36rem, 100vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              )}
            </div>
            <div className="flex flex-col justify-center p-6 md:p-10">
              <Meta article={featured} />
              <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">{featured.title}</h2>
              <p className="mt-3 line-clamp-4 text-foreground/70">{featured.excerpt}</p>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                Les artikkelen <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        )}

        {rest.length > 0 && (
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((a) => (
              <li key={a.slug}>
                <Link href={`/blogg/${a.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
                  <div className="relative aspect-[16/10] bg-secondary">
                    {a.image && (
                      <Image
                        src={a.image}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 22rem, (min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <Meta article={a} />
                    <h2 className="mt-2 font-serif text-2xl leading-snug">{a.title}</h2>
                    <p className="mt-2 line-clamp-3 text-sm text-foreground/70">{a.excerpt}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
