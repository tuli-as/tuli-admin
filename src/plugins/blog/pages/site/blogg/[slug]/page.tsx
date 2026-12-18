import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { getPublishedArticle, listPublishedArticles } from "../../../../api/articles";
import { readingMinutes } from "@/lib/article-html";
import { ArticleJsonLd, BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { Button } from "@/components/ui/button";
import { siteConstants } from "@/lib/tenant/site-constants";
// Built ahead of time without a request: the business comes from [tenant]
import { staticSlugs } from "@/lib/tenant/prebuild";
import { externalLinkProps } from "@/lib/utils";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";

interface Props {
  params: Promise<{ slug: string }>;
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

export async function generateStaticParams({ params }: { params: { tenant: string } }) {
  const slugs = await staticSlugs(params.tenant, async () => (await listPublishedArticles()).map((a) => a.slug));
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedArticle(slug);
  if (!article) return { title: "Fant ikke artikkelen" };
  const description = article.seoDescription || article.excerpt;
  return {
    title: article.seoTitle || article.title,
    description,
    alternates: { canonical: `/blogg/${slug}` },
    openGraph: {
      type: "article",
      title: article.title,
      description,
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: article.author ? [article.author] : undefined,
      images: article.image ? [{ url: article.image }] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { BOOKING_URL } = await siteConstants();
  const { slug } = await params;
  const article = await getPublishedArticle(slug);
  if (!article) notFound();
  const more = (await listPublishedArticles()).filter((a) => a.slug !== slug).slice(0, 3);

  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <ArticleJsonLd article={article} />
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: "Blogg", href: "/blogg" },
          { name: article.title, href: `/blogg/${article.slug}` },
        ]}
      />

      <article className="mx-auto max-w-3xl">
        <Link href="/blogg" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Bloggen
        </Link>

        <header className="mt-6">
          <h1 className="font-serif text-4xl font-normal leading-[1.1] tracking-tight md:text-5xl">{article.title}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground/65">
            {article.author && (
              <>
                <span>{article.author}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              <time dateTime={article.publishedAt}>{dateFormat.format(new Date(article.publishedAt))}</time>
            </span>
            <span aria-hidden>·</span>
            <span>{readingMinutes(article.body)} min lesing</span>
          </p>
          {article.excerpt && <p className="mt-6 text-lg leading-relaxed text-foreground/80 md:text-xl">{article.excerpt}</p>}
        </header>

        {article.image && (
          <div className="relative mt-8 aspect-[16/10] overflow-hidden rounded-3xl bg-secondary">
            <Image src={article.image} alt="" fill priority sizes="(min-width: 768px) 48rem, 100vw" className="object-cover" />
          </div>
        )}

        <div className="article-body mt-10" dangerouslySetInnerHTML={{ __html: article.body }} />

        <aside className="mt-14 rounded-3xl bg-secondary/70 p-6 md:p-8">
          <h2 className="font-serif text-2xl">Usikker på hva som passer deg?</h2>
          <p className="mt-2 text-foreground/75">
            {copyText(await getSite(), "blogg.consultation")}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild className="rounded-full">
              <a href={BOOKING_URL} {...externalLinkProps(BOOKING_URL)}>
                Bestill konsultasjon
              </a>
            </Button>
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/behandlinger">Se behandlinger</Link>
            </Button>
          </div>
        </aside>
      </article>

      {more.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl" aria-labelledby="flere-artikler">
          <h2 id="flere-artikler" className="font-serif text-3xl">
            Mer fra bloggen
          </h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((a) => (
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
                  <div className="p-5">
                    <h3 className="font-serif text-xl leading-snug">{a.title}</h3>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
