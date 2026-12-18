import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import type { PageRow } from "../api/pages";
import ConsentLinks from "./ConsentLinks";
import { withHeadings } from "./own-texts";

/** The business's own terms or privacy policy (own-texts.ts), in place of the platform's text at the same address */
export default function OwnTextPage({ page }: { page: PageRow }) {
  const { html, toc } = withHeadings(page.body);
  return (
    <div className="container mx-auto px-4 py-10 md:py-14">
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: page.title, href: `/${page.slug}` },
        ]}
      />
      <article className="mx-auto max-w-3xl">
        <h1 className="break-words font-serif text-4xl font-normal tracking-tight text-balance md:text-6xl">
          {/* The browser's own hyphenation splits it in the wrong place on a phone */}
          {page.title.replace(/personvern(?=erklæring)/i, "$&\u00ad")}
        </h1>
        {page.intro && <p className="mt-4 text-foreground/65">{page.intro}</p>}
        {toc.length > 0 && (
          <nav aria-label="Innhold" className="mt-8 border-y py-5">
            <ul className="gap-x-8 sm:columns-2">
              {toc.map((t) => (
                <li key={t.id} className="break-inside-avoid py-0.5">
                  <a href={`#${t.id}`} className="underline-offset-4 hover:underline">
                    {t.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <ConsentLinks>
          <div className="article-body mt-8 [&_h2]:scroll-mt-28" dangerouslySetInnerHTML={{ __html: html }} />
        </ConsentLinks>
      </article>
    </div>
  );
}
