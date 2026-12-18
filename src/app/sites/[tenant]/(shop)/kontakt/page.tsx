import type { Metadata } from "next";
import { ArrowRight, CalendarCheck, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { LocalBusinessJsonLd } from "@/components/seo/JsonLd";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";
import { getWords } from "@/lib/tenant/get-words";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

async function pageMetadata(): Promise<Metadata> {
  const [{ PHONE, BRAND_NAME }, site] = await Promise.all([siteConstants(), getSite()]);
  return {
    title: "Kontakt oss",
    description: copyText(site, "kontakt.description", { brand: BRAND_NAME, phone: PHONE }),
    alternates: { canonical: "/kontakt" },
  };
}

async function ContactPage() {
  const [w, site] = await Promise.all([getWords(), getSite()]);
  const { ADDRESS, COMPANY_NAME, ORG_NUMBER, BOOKING_URL, PHONE, EMAIL } = await siteConstants();
  const GOOGLE_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`;
  // A business that chose its trade at sign-up shows only what has something behind it: no «Bestill time»
  // without booking, no «Ring» without a phone, no map without an address (simulering 2026-11-29, F5).
  // Those set up by Tuli (no industry) keep the page as it was.
  const chosen = Boolean(site.industry);
  const booking = !chosen || Boolean(BOOKING_URL);
  const phone = !chosen || Boolean(PHONE.trim());
  const address = !chosen || Boolean(ADDRESS?.trim());
  const ways = [phone && "ring", "send e-post", booking && "bestill time direkte"].filter((x) => x !== false);
  const said = ways.length > 1 ? `${ways.slice(0, -1).join(", ")} eller ${ways.at(-1)}` : ways[0];
  const intro = chosen
    ? `Har du spørsmål? ${said.charAt(0).toUpperCase()}${said.slice(1)}.`
    : `Spørsmål om en ${w.service}, en bestilling eller et produkt? Ring, send e-post eller bestill time direkte.`;
  const channels = [
    booking && {
      icon: CalendarCheck,
      title: "Bestill time",
      text: `Se ledige timer og bestill ${w.service} på nett.`,
      action: "Til timebestilling",
      href: BOOKING_URL,
      external: BOOKING_URL.startsWith("http"),
    },
    phone && {
      icon: Phone,
      title: "Ring oss",
      text: PHONE,
      action: "Ring",
      href: `tel:${PHONE.replace(/\s/g, "")}`,
    },
    {
      icon: Mail,
      title: "Send e-post",
      text: EMAIL,
      action: "Skriv til oss",
      href: `mailto:${EMAIL}`,
    },
  ].filter((c) => c !== false);
  return (
    <>
      <LocalBusinessJsonLd />
      <div className="container mx-auto px-4 py-12 md:py-16">
        <div className="mx-auto max-w-5xl">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Kontakt</p>
          <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight">Kontakt oss</h1>
          <p className="mt-4 max-w-2xl text-lg text-foreground/75 leading-relaxed">
            {intro}
          </p>

          <ul className={`mt-10 grid gap-3 ${channels.length === 3 ? "md:grid-cols-3" : channels.length === 2 ? "md:grid-cols-2" : ""}`}>
            {channels.map(({ icon: Icon, title, text, action, href, external }) => (
              <li key={title}>
                <a
                  href={href}
                  {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="group flex h-full flex-col rounded-2xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary">
                    <Icon className="h-4 w-4 text-primary" aria-hidden />
                  </span>
                  <span className="mt-4 font-serif text-2xl">{title}</span>
                  <span className="mt-1 flex-1 text-sm text-foreground/70 [overflow-wrap:anywhere]">{text}</span>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
                    {action} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-3">
            {address ? (
              <section className="rounded-2xl border bg-card p-5 shadow-sm" aria-labelledby="adresse">
                <h2 id="adresse" className="flex items-center gap-2 font-medium">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden /> {w.place.charAt(0).toUpperCase() + w.place.slice(1)}
                </h2>
                <p className="mt-2 text-foreground/75">{ADDRESS}</p>
                <a
                  href={GOOGLE_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                >
                  Vis på kart <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
                <p className="mt-4 text-xs text-muted-foreground">
                  {COMPANY_NAME}
                  {ORG_NUMBER && ` · Org.nr. ${ORG_NUMBER}`}
                </p>
              </section>
            ) : (
              // No address yet: only who the business is
              <p className="text-xs text-muted-foreground">
                {COMPANY_NAME}
                {ORG_NUMBER && ` · Org.nr. ${ORG_NUMBER}`}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default visitorPage(ContactPage);
export const generateMetadata = visitorMetadata(pageMetadata);
