import Image, { getImageProps } from "next/image";
import HeroVideo from "@/components/home/HeroVideo";
import Wave from "./Wave";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { LocalBusinessJsonLd, OrganizationJsonLd } from "@/components/seo/JsonLd";
import { siteConstants, type constantsOf } from "@/lib/tenant/site-constants";
import { cn } from "@/lib/utils";
import { readableOn } from "@/lib/tenant/brand-style";
import { blocksOf, HERO_HEIGHTS, heroAsElements, surfaceLook } from "@/lib/tenant/site-design";
import { siteForRender } from "@/lib/tenant/render";
import Blocks, { Elements } from "./Blocks";

// The home page of the standard template: the hero (text, image, buttons
// and height), then the sections in the owner's order (Blocks.tsx, src/lib/tenant/site-design.ts). In the
// owner's preview it is drawn from the draft in the editor (src/lib/tenant/render.ts). Edited in Admin →
// Nettside → Rediger. Parts marked data-edit can be clicked in the preview.

export default async function HomeStandard() {
  const { settings: site, modules, c, preview } = await siteForRender();
  const content = site.content ?? {};
  const hero = content.hero ?? {};
  // Its own background where there is no picture; the texts follow it
  const heroLook = surfaceLook(hero.bg, site.brand?.themeColor);
  // Without a picture or its own background, the hero is the business's colour: light when the colour is
  // light (a yellow, a beige), so the header, the title and the text are dark on it, not white
  const brandLight = !hero.image && !heroLook && readableOn(site.brand?.themeColor ?? "") === "#1c1917" && /^#[0-9a-f]{6}$/i.test(site.brand?.themeColor ?? "");
  const light = Boolean(heroLook && !hero.image && !heroLook.dark) || brandLight;
  const heroText = light ? "text-[var(--foreground)]" : "text-white";
  const elements = heroAsElements(hero, { brandName: c.BRAND_NAME, tagline: site.brand?.tagline, bookingUrl: c.BOOKING_URL, modules });
  // In the middle of it, over an even shade (a customer's, Ryan 2026-11-26); else at the bottom, to the left
  const middle = hero.align === "midten";
  // On phones: the texts on a colour above the picture (a customer's, Ryan 2026-11-27)
  const stack = hero.image ? hero.mobileStack : undefined;

  return (
    <>
      <OrganizationJsonLd />
      <LocalBusinessJsonLd />
      <section
        data-header-dark={(!heroLook && !brandLight) || hero.image || heroLook?.dark || undefined}
        data-header-brand-light={brandLight || undefined}
        data-edit="heroImage"
        data-edit-only
        className={cn(
          "relative -mt-16 flex overflow-hidden bg-primary pt-16 text-primary-foreground",
          middle ? "items-center justify-center" : "items-end",
          HERO_HEIGHTS[hero.height ?? "stor"],
          stack && "max-md:min-h-0 max-md:flex-col max-md:items-stretch max-md:bg-[var(--hero-stack)]"
        )}
        style={heroLook && !hero.image ? (heroLook.style as React.CSSProperties) : stack ? ({ "--hero-stack": stack } as React.CSSProperties) : undefined}
      >
        {hero.image && (
          // Behind the texts; on phones with mobileStack, its own row under them, fading up into the colour
          <div className={cn("absolute inset-0", stack && "max-md:relative max-md:inset-auto max-md:order-2 max-md:aspect-[6/5]")}>
            <HeroPicture image={hero.image} alt={hero.imageAlt} mobile={hero.mobileImage} />
            {/* A silent video on a loop over the picture, started after the page has loaded (Ryan 2026-11-26) */}
            {hero.video && <HeroVideo src={hero.video} mobileSrc={hero.mobileVideo} />}
            {stack && <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-[var(--hero-stack)] to-transparent md:hidden" aria-hidden />}
          </div>
        )}
        {/* A round stamp in the top corner, on big screens (Ryan 2026-11-26) */}
        {hero.stamp && (
          // eslint-disable-next-line @next/next/no-img-element -- a small stamp of any shape (often SVG)
          <img src={hero.stamp} alt="" className="absolute right-[max(24px,4vw)] top-28 z-[1] hidden w-[clamp(96px,8.4vw,128px)] xl:block" />
        )}
        {hero.image && hero.shade !== false && <div className={cn("absolute inset-0", middle ? "bg-gradient-to-b from-black/50 via-black/30 to-black/55" : "bg-gradient-to-t from-black/70 via-black/30 to-black/10")} aria-hidden />}
        {/* Without the shade, the bottom fades into the wavy edge's colour (Ryan 2026-11-26) */}
        {hero.image && hero.shade === false && hero.edge === "bolge" && hero.edgeColor && (
          <div className="absolute inset-x-0 bottom-0 h-[clamp(90px,11vw,150px)]" style={{ background: `linear-gradient(180deg, transparent 0%, color-mix(in oklab, ${hero.edgeColor} 72%, transparent) 58%, ${hero.edgeColor} 100%)` }} aria-hidden />
        )}
        <div
          className={cn(
            "container relative mx-auto px-4",
            middle ? "pb-10 pt-16 text-center" : "pb-16 md:pb-24",
            // On phones above the picture, in the middle
            stack && "max-md:order-1 max-md:pb-6 max-md:pt-8 max-md:text-center max-md:[&_.flex-wrap]:justify-center max-md:[&_[data-elementer]>*]:mx-auto max-md:[&_[data-elementer]]:items-center"
          )}
        >
          {/* Its title, text and buttons, and what the owner added, all as elements (Ryan 2026-11-24:
              they can be moved and deleted like in a section); the texts follow the hero's colour */}
          <div className={heroText}>
            <Elements b={{ id: "hero", elements, columns: hero.columns }} preview={preview} onColour={!light} onBrandLight={brandLight} hero center={middle} logo={c.LOGO} />
          </div>
        </div>
        {/* Unsplash asks for the photographer's name with the photo */}
        {hero.image && hero.imageCredit && (
          <a
            href={`${hero.imageCredit.url}?utm_source=tuli&utm_medium=referral`}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-3 right-4 text-[11px] text-white/70 hover:text-white"
          >
            Foto: {hero.imageCredit.name} / Unsplash
          </a>
        )}
      </section>
      {/* A wavy edge that drips from the hero over the page, in its own colour (Ryan 2026-11-26) */}
      {hero.edge === "bolge" && <Wave color={hero.edgeColor ?? "var(--primary)"} className="relative z-[2] -mt-px -mb-[clamp(26px,3.4vw,50px)]" />}

      <Blocks blocks={blocksOf(content, modules)} ctx={{ c, settings: site, modules, preview }} />
    </>
  );
}

/**
 * The hero's picture, with its own for phones when there is one (Ryan 2026-11-26): a <picture> lets the
 * browser fetch only the one it needs (`preload` would fetch both, so the <img> gets fetchPriority).
 */
function HeroPicture({ image, alt = "", mobile }: { image: string; alt?: string; mobile?: string }) {
  if (!mobile) return <Image src={image} alt={alt} fill priority sizes="100vw" className="object-cover" />;
  const common = { alt, fill: true, sizes: "100vw" };
  const {
    props: { srcSet: desktop },
  } = getImageProps({ ...common, src: image });
  const {
    props: { srcSet: phone, ...rest },
  } = getImageProps({ ...common, src: mobile });
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={desktop} />
      <source media="(max-width: 767px)" srcSet={phone} />
      <img {...rest} alt={alt} className="object-cover" loading="eager" fetchPriority="high" />
    </picture>
  );
}

/** Address, phone, e-mail and opening hours, on the home and about pages */
export async function Contact({ c: given, heading }: { c?: ReturnType<typeof constantsOf>; /** Its own heading (written on the page in the builder); missing = «Finn oss» */ heading?: React.ReactNode } = {}) {
  const c = given ?? (await siteConstants());
  if (!c.ADDRESS && !c.PHONE && !c.EMAIL && !c.OPENING_HOURS.length) return null;
  return (
    <section className="container mx-auto grid gap-8 px-4 py-16 md:grid-cols-2 md:py-20">
      <div>
        <h2 className="font-serif text-3xl">{heading ?? "Finn oss"}</h2>
        <ul className="mt-5 space-y-3 text-foreground/80">
          {c.ADDRESS && (
            <li className="flex gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0" aria-hidden /> <span data-edit="address">{c.ADDRESS}</span>
            </li>
          )}
          {c.PHONE && (
            <li className="flex gap-3">
              <Phone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <a data-edit="phone" href={`tel:${c.PHONE.replace(/\s/g, "")}`} className="underline-offset-4 hover:underline">
                {c.PHONE}
              </a>
            </li>
          )}
          {c.EMAIL && (
            <li className="flex gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <a data-edit="email" href={`mailto:${c.EMAIL}`} className="underline-offset-4 hover:underline">
                {c.EMAIL}
              </a>
            </li>
          )}
        </ul>
      </div>
      {c.OPENING_HOURS.length > 0 && (
        <div>
          <h2 className="flex items-center gap-2 font-serif text-3xl">
            <Clock className="h-6 w-6" aria-hidden /> Åpningstider
          </h2>
          <dl data-edit="openingHours" data-edit-only className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-foreground/80">
            {c.OPENING_HOURS.map((h) => (
              <div key={h.days} className="contents">
                <dt>{h.days}</dt>
                <dd>{h.hours}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
