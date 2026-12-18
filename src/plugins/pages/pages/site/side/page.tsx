import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { getPublishedPage, listPublishedPages } from "../../../api/pages";
import { articleText } from "@/lib/article-html";
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import { Button } from "@/components/ui/button";
import { siteConstants } from "@/lib/tenant/site-constants";
import { hasModule } from "@/lib/tenant/context";
import { siteForRender } from "@/lib/tenant/render";
import { livePages } from "@/lib/tenant/site-design";
import OwnPage from "@/components/sites/standard/OwnPage";
// Built ahead of time without a request: the business comes from [tenant]
import { staticSlugs } from "@/lib/tenant/prebuild";

// The owner's own pages at /<slug>: those made in the website builder (Mine sider, content.pages), and
// the text pages from before (Admin → Mine sider, the pages table). The site's own routes are served
// first, so this only sees addresses nothing else claims.

interface Props {
  params: Promise<{ side: string }>;
}

export async function generateStaticParams({ params }: { params: { tenant: string } }) {
  const slugs = await staticSlugs(params.tenant, async () => ((await hasModule("pages")) ? (await listPublishedPages()).map((p) => p.slug) : []));
  return slugs.map((side) => ({ side }));
}

/** A page made in the website builder (Mine sider), from the draft in the owner's preview */
async function builtPage(slug: string) {
  const site = await siteForRender();
  const page = livePages(site.settings.content, site.modules).find((p) => p.slug === slug && p.slug !== "om-oss");
  return page ? { page, site } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!(await hasModule("pages"))) return {};
  const built = await builtPage((await params).side);
  if (built) return { title: built.page.title, description: built.page.description, alternates: { canonical: `/${built.page.slug}` } };
  const page = await getPublishedPage((await params).side);
  if (!page) return {};
  const description = page.intro || articleText(page.body).slice(0, 160);
  return {
    title: page.title,
    description,
    alternates: { canonical: `/${page.slug}` },
    openGraph: { title: page.title, description, images: page.image ? [{ url: page.image }] : undefined },
  };
}

export default async function CustomPage({ params }: Props) {
  const { EMAIL, PHONE } = await siteConstants();
  if (!(await hasModule("pages"))) notFound();
  const built = await builtPage((await params).side);
  if (built) return <OwnPage page={built.page} ctx={{ c: built.site.c, settings: built.site.settings, modules: built.site.modules, preview: built.site.preview }} />;
  const page = await getPublishedPage((await params).side);
  if (!page) notFound();

  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: page.title, href: `/${page.slug}` },
        ]}
      />
      <article className="mx-auto max-w-3xl">
        <h1 className="font-serif font-normal text-4xl tracking-tight text-balance md:text-6xl">{page.title}</h1>
        {page.intro && <p className="mt-5 text-lg leading-relaxed text-foreground/75">{page.intro}</p>}
        {page.image && (
          <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-3xl bg-secondary">
            <Image src={page.image} alt="" fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
          </div>
        )}
        {page.body && <div className="article-body mt-8" dangerouslySetInnerHTML={{ __html: page.body }} />}

        {page.gallery.length > 0 && (
          <ul className="mt-10 grid grid-cols-2 gap-3 md:gap-4">
            {page.gallery.map((src, i) => (
              <li key={src} className={`relative overflow-hidden rounded-2xl bg-secondary ${page.gallery.length % 2 === 1 && i === 0 ? "col-span-2 aspect-[16/9]" : "aspect-[4/3]"}`}>
                <Image src={src} alt="" fill sizes="(min-width: 768px) 384px, 50vw" className="object-cover" />
              </li>
            ))}
          </ul>
        )}

        {page.showContact && (
          <section className="mt-12 rounded-3xl bg-card p-6 shadow-sm md:p-8" aria-labelledby="kontakt">
            <h2 id="kontakt" className="font-serif text-3xl">Ta kontakt</h2>
            <p className="mt-2 text-foreground/75">Send oss en e-post eller ring, så tar vi en prat.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild className="rounded-full">
                <a href={`mailto:${EMAIL}?subject=${encodeURIComponent(page.title)}`}>
                  <Mail className="h-4 w-4" /> {EMAIL}
                </a>
              </Button>
              <Button asChild variant="outline" className="rounded-full">
                <a href={`tel:${PHONE.replace(/\s/g, "")}`}>
                  <Phone className="h-4 w-4" /> {PHONE}
                </a>
              </Button>
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
