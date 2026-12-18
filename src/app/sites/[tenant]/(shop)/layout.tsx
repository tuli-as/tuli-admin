import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import GoogleAnalytics from "@/components/analytics/GoogleAnalytics";
import CookieConsent from "@/components/analytics/CookieConsent";
import VisitCounter from "@/components/analytics/VisitCounter";
import { getSite, getTenant } from "@/lib/tenant/context";
import { siteConstants } from "@/lib/tenant/site-constants";
import { navFor, siteForRender } from "@/lib/tenant/render";
import { SOCIAL, surfaceLook } from "@/lib/tenant/site-design";
import { copyText } from "@/lib/tenant/copy";
import LuftigLayout from "@/components/sites/luftig/Layout";
import { wordsFor } from "@/lib/tenant/words";
import { closedToVisitor } from "@/lib/tenant/visitors";

// Public site chrome, Google Analytics (with consent) and the anonymous visit counter (no consent
// needed, see VisitCounter). The admin (src/app/admin) has its own layout without any of them.
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  // The menu and the footer are the owner's texts too (src/lib/tenant/visitors.ts)
  if (await closedToVisitor()) return null;
  const [{ BRAND_NAME, BOOKING_URL, FREE_SHIPPING_THRESHOLD }, settings, { modules }] = await Promise.all([
    siteConstants(),
    getSite(),
    getTenant(),
  ]);
  const gaId = settings.analytics?.gaId ?? "";
  // The standard template's header: the owner's menu and logo, from the draft in the owner's preview
  const standard = await siteForRender();

  // The layout «Luftig» has its own header, footer and cookie banner (Admin → Nettside → Rediger → Stil)
  if (standard.settings.design?.layout === "luftig") {
    return (
      <>
        <LuftigLayout site={standard}>{children}</LuftigLayout>
        <GoogleAnalytics gaId={gaId} />
        <VisitCounter />
      </>
    );
  }

  return (
    <>
      <Header
        site={{
          BRAND_NAME,
          LOGO: standard.c.LOGO,
          BOOKING_URL,
          FREE_SHIPPING_THRESHOLD,
          modules,
          nav: await navFor(standard.settings, modules),
          look: surfaceLook(standard.settings.design?.header, standard.settings.brand?.themeColor),
          // The social media in the header too, when the owner chose it (Ryan 2026-11-26)
          logoWide: standard.settings.design?.logo === "bred",
          servicesLabel: wordsFor(settings).Services,
          socials: standard.settings.nav?.social ? SOCIAL.flatMap((s) => (standard.settings.social?.[s.key] ? [{ key: s.key, label: s.label, href: standard.settings.social[s.key]! }] : [])) : [],
        }}
      />
      <main className="flex-1">{children}</main>
      <Footer />
      <GoogleAnalytics gaId={gaId} />
      <CookieConsent gaId={gaId} title={copyText(settings, "samtykke.tittel")} text={copyText(settings, "samtykke.tekst")} />
      <VisitCounter />
    </>
  );
}
