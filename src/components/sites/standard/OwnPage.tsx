import { BreadcrumbJsonLd } from "@/components/seo/JsonLd";
import type { SitePage } from "@/lib/tenant/types";
import Image from "next/image";
import { cn } from "@/lib/utils";
import Blocks, { Txt, type BlockContext } from "./Blocks";

/** A page the owner made in the website builder (Mine sider): its title, then its sections */
export default function OwnPage({ page, ctx }: { page: SitePage; ctx: BlockContext }) {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Hjem", href: "/" },
          { name: page.title, href: `/${page.slug}` },
        ]}
      />
      {/* A big picture behind its name (Ryan 2026-11-26: a customer's Gården) */}
      {page.image && !page.hideHeader ? (
        <header data-header-dark className="relative -mt-16 h-[clamp(440px,78vh,820px)] overflow-hidden bg-[#3a2a22] text-white">
          <Image src={page.image} alt={page.imageAlt ?? ""} fill priority sizes="100vw" className="object-cover [object-position:50%_62%]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(30,18,10,.18)_0%,rgba(30,18,10,0)_30%,rgba(30,18,10,.62)_100%)]" aria-hidden />
          <div className="container relative mx-auto flex h-full flex-col justify-end gap-4 px-4 pb-[clamp(40px,6vw,72px)]">
            {page.eyebrow && <p className="text-xs font-bold uppercase tracking-[0.14em] md:text-[13px]">{page.eyebrow}</p>}
            <Txt as="h1" path="page:title" plain look={page.looks?.title} value={page.title} placeholder="Navnet på siden" preview={ctx.preview} className="font-serif text-[clamp(60px,9vw,132px)] font-normal leading-[0.92] tracking-tight" />
          </div>
        </header>
      ) : null}
      {/* Not shown when the first section has the page's heading (Ryan 2026-11-26); faded in the editor */}
      {!page.image && (!page.hideHeader || ctx.preview) && (
      <header className={cn("container mx-auto px-4 pb-2 pt-12 md:pt-20", page.hideHeader && "opacity-45")} data-skjult={page.hideHeader ? "Skjult for besøkende" : undefined}>
        {page.eyebrow && <p className="over mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">{page.eyebrow}</p>}
        <Txt as="h1" path="page:title" plain look={page.looks?.title} value={page.title} placeholder="Navnet på siden" preview={ctx.preview} className="max-w-4xl font-serif text-5xl font-normal tracking-tight text-balance md:text-7xl" />
        <Txt path="page:description" plain look={page.looks?.description} value={page.description} placeholder="En kort beskrivelse av siden (valgfritt)" preview={ctx.preview} className="mt-4 max-w-2xl text-lg leading-relaxed text-foreground/75" />
      </header>
      )}
      <Blocks blocks={page.blocks} ctx={ctx} />
    </>
  );
}
