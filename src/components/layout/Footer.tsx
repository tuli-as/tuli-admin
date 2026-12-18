import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Instagram } from "lucide-react";
import SocialIcon from "./SocialIcon";
import { Separator } from "@/components/ui/separator";
import PaymentLogos from "./PaymentLogos";
import ConsentSettingsLink from "@/components/analytics/ConsentSettingsLink";
import { isVippsConfigured } from "@/lib/vipps";
import { isStripeConfigured } from "@/lib/stripe/config";
import { wordsFor } from "@/lib/tenant/words";
import { listFooterPages } from "@/plugins/pages/api/pages";
import { siteForRender } from "@/lib/tenant/render";
import { DEFAULT_FOOTER_LINKS, liveLinks, SOCIAL } from "@/lib/tenant/site-design";
import { footerLook } from "@/lib/tenant/rolig";
import { getTenant } from "@/lib/tenant/context";
import { isPathEnabled } from "@/lib/tenant/modules";
import PixelFlower from "@/components/brand/PixelFlower";

export default async function Footer() {
  // The owner's draft in the owner's preview (src/lib/tenant/render.ts)
  const [{ settings, c }, { modules }] = await Promise.all([siteForRender(), getTenant()]);
  const { ADDRESS, COMPANY_NAME, INSTAGRAM_HANDLE, INSTAGRAM_URL, ORG_NUMBER, BRAND_NAME, LOGO } = c;
  // The owner's background for the footer; the logo is made light only on dark
  const look = footerLook(settings);
  const footerDark = look ? look.dark : true;
  const footerStyle = look
    ? ({ "--footer": look.style.background, "--footer-foreground": look.style.color, "--primary": look.style["--primary"] } as React.CSSProperties)
    : undefined;
  const gaId = settings.analytics?.gaId ?? "";
  // The owner's own shortcuts, «Bli medlem» and payment logos, if chosen (Ryan 2026-11-24)
  const design = settings.design;
  const ownLinks = design?.footerLinks;
  // Pages written in Admin → Sider that should be linked here (not when the owner chose the shortcuts)
  const pages = modules.pages && !ownLinks ? await listFooterPages() : [];
  // Only links to what the business has switched on (src/lib/tenant/modules.ts)
  const services = wordsFor(settings).Services;
  const quickLinks = (ownLinks ? liveLinks(ownLinks, modules) : DEFAULT_FOOTER_LINKS.filter((link) => isPathEnabled(link.href, modules))).map((link) =>
    link.href === "/behandlinger" && link.label === "Behandlinger" ? { ...link, label: services } : link,
  );
  const socials = SOCIAL.filter((s) => settings.social?.[s.key]);
  const legalLinks = [
    { href: "/personvern", label: "Personvernerklæring" },
    { href: "/salgsbetingelser", label: "Salgsbetingelser" },
    { href: "/frakt-og-retur", label: "Frakt og retur" },
  ].filter((link) => isPathEnabled(link.href, modules));
  const footerLink = "text-sm text-footer-foreground/70 hover:text-footer-foreground transition-colors";
  return (
    <footer
      data-header-dark={footerDark || undefined}
      data-edit="footer"
      data-edit-only=""
      className="bg-footer text-footer-foreground mt-auto print:hidden"
      style={footerStyle}
    >
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Logo – the brown logo made light for the dark background */}
          <div>
            <Link href="/" aria-label={`${BRAND_NAME} – forside`} className="inline-block">
              {/* Its own logo for the footer, as it is (such as an emblem, Ryan 2026-11-26) */}
              {design?.footerLogo ? (
                // eslint-disable-next-line @next/next/no-img-element -- a logo of any shape (often SVG), sized by width
                <img src={design.footerLogo} alt={BRAND_NAME} className="h-auto w-32" />
              ) : LOGO ? (
                <Image src={LOGO} alt={BRAND_NAME} width={90} height={80} className={`h-16 w-auto opacity-90 ${footerDark ? "brightness-0 invert" : ""}`} />
              ) : (
                <span className="font-serif text-3xl">{BRAND_NAME}</span>
              )}
            </Link>
            {/* Always there (hidden when empty), so the owner's preview can fill it in while they type */}
            <p data-edit="tagline" hidden={!settings.brand?.tagline} className="mt-4 max-w-[16rem] text-sm text-footer-foreground/70">
              {settings.brand?.tagline}
            </p>

            {/* Customer club */}
            {modules.club && design?.footerMember !== false && (
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
                <Link
                  href="/kundeklubb#bli-medlem"
                  className="inline-flex h-10 items-center rounded-full bg-footer-foreground px-5 text-sm font-medium text-footer transition-opacity hover:opacity-90"
                >
                  Bli medlem
                </Link>
                <Link
                  href="/kundeklubb#fordeler"
                  className="group inline-flex items-center gap-1.5 text-sm text-footer-foreground/75 transition-colors hover:text-footer-foreground"
                >
                  Se fordeler
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </div>
            )}
          </div>

          {/* Company info */}
          <div className="space-y-4">
            <h4 className="font-semibold">Bedriftsinformasjon</h4>
            <div className="text-sm text-footer-foreground/70 space-y-1 italic">
              <p>{COMPANY_NAME}</p>
              <p>{ADDRESS}</p>
              {ORG_NUMBER && <p>Org.nr: {ORG_NUMBER}</p>}
{/* The owner's links to social media (Admin → Nettside → Rediger → Footer) */}
              {socials.length > 0 && (
                <p data-edit="social" data-edit-only className="flex flex-wrap gap-x-4 gap-y-2 pt-1 not-italic">
                  {socials.map((s) => (
                    <a key={s.key} href={settings.social?.[s.key]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition-colors hover:text-footer-foreground">
                      <SocialIcon name={s.key} /> {s.label.replace(" (Twitter)", "")}
                    </a>
                  ))}
                </p>
              )}
{INSTAGRAM_URL && (
              <p className="pt-1 not-italic">
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-footer-foreground transition-colors"
                >
                  <Instagram className="h-4 w-4" aria-hidden />
                  {INSTAGRAM_HANDLE}
                </a>
              </p>
              )}
            </div>
          </div>

          {/* Quick links (none chosen: no column) */}
          <div className="space-y-4" hidden={!quickLinks.length && !pages.length}>
            <h4 className="font-semibold">{design?.footerLinksTitle || "Snarveier"}</h4>
            <nav className="flex flex-col gap-2">
              {quickLinks.map((link, i) => (
                <Link key={`${link.href}-${i}`} href={link.href} className={footerLink}>
                  {link.label}
                </Link>
              ))}
              {pages.map((page) => (
                <Link
                  key={page.slug}
                  href={`/${page.slug}`}
                  className={footerLink}
                >
                  {page.title}
                </Link>
              ))}
            </nav>
          </div>

          {/* Legal */}
          <div className="space-y-4">
            <h4 className="font-semibold">Juridiske sider</h4>
            <nav className="flex flex-col gap-2">
              {legalLinks.map((link) => (
                <Link key={link.href} href={link.href} className={footerLink}>
                  {link.label}
                </Link>
              ))}
              <ConsentSettingsLink gaId={gaId} className="text-left text-sm text-footer-foreground/70 hover:text-footer-foreground transition-colors" />
            </nav>
          </div>
        </div>

        <Separator className="my-8 bg-footer-foreground/15" />

        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-footer-foreground/70">
          <p>
            &copy; {new Date().getFullYear()},{" "}
            <Link href="/" className="hover:text-footer-foreground">
              {BRAND_NAME}
            </Link>
          </p>
          {/* Only when the business takes payment: logos before that promise what is not there (simulering 2026-11-28) */}
          {design?.footerPayments !== false && (await isStripeConfigured()) && <PaymentLogos vipps={await isVippsConfigured()} />}
        </div>
      </div>

      {/* Credit: its own darker strip at the very bottom */}
      <div className="bg-black/25">
        {/* With Tuli's pixel flower, without the company name (Ryan 2026-11-28) */}
        <p className="container mx-auto flex items-center justify-center gap-1.5 px-4 py-3 text-center text-xs tracking-wide text-footer-foreground/70">
          Nettside laget av
          <a
            href="https://tuli.no"
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 font-semibold text-footer-foreground underline-offset-4 hover:underline"
          >
            <PixelFlower size={17} />
            Tuli.no
          </a>
        </p>
      </div>
    </footer>
  );
}
