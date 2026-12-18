import Image from "next/image";
import { siteForRender } from "@/lib/tenant/render";
import { livePages } from "@/lib/tenant/site-design";
import { Txt } from "./Blocks";
import OwnPage from "./OwnPage";
import { Contact } from "./StandardHome";

// «Om oss» in the standard template, from content.about (Admin → Innstillinger → Nettside)

export default async function AboutStandard() {
  const { c, settings: site, modules, preview } = await siteForRender();
  // An Om oss page made in the website builder takes this one's place
  const built = livePages(site.content, modules).find((p) => p.slug === "om-oss");
  if (built) return <OwnPage page={built} ctx={{ c, settings: site, modules, preview }} />;
  const about = site.content?.about ?? {};
  return (
    <>
      <section className="container mx-auto px-4 py-12 md:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">Om oss</p>
          <Txt as="h1" path="about:title" value={about.title} fallback={c.BRAND_NAME} look={about.looks?.title} placeholder="Skriv en overskrift" preview={preview} className="font-serif text-5xl font-normal tracking-tight text-balance md:text-6xl" />
          {about.image && (
            <div className="relative mt-10 aspect-[16/9] overflow-hidden rounded-3xl">
              <Image src={about.image} alt="" fill sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
            </div>
          )}
          <Txt multiline path="about:text" value={about.text} fallback={site.brand?.tagline || `Velkommen til ${c.BRAND_NAME}.`} look={about.looks?.text} placeholder="Fortell hvem dere er" preview={preview} className="mt-8 space-y-5 text-lg leading-relaxed text-foreground/80" />
        </div>
      </section>
      <Contact c={c} />
    </>
  );
}
