import { getTenant } from "@/lib/tenant/context";
import { siteForRender, navFor } from "@/lib/tenant/render";
import { copyText } from "@/lib/tenant/copy";
import { luftigLook } from "@/lib/tenant/luftig";
import { DEFAULT_NAV, headerCta, liveLinks, SOCIAL, surfaceLook } from "@/lib/tenant/site-design";
import { wordsFor } from "@/lib/tenant/words";
import { isPathEnabled } from "@/lib/tenant/modules";
import { isStripeConfigured } from "@/lib/stripe/config";
import { isVippsConfigured } from "@/lib/vipps";
import { getOwnText, listFooterPages } from "@/plugins/pages/api/pages";
import { ACCOUNT_PLUGINS, CART_PLUGINS } from "@/plugins/registry";
import Consent from "./Consent";
import Footer from "./Footer";
import Header from "./Header";
import "./luftig.css";

/**
 * The layout «Luftig» of the standard template (SiteDesign.layout, Admin → Nettside → Rediger → Stil): its
 * own header, menu, footer and cookie banner round the page, and the look of the sections (luftig.css).
 * Everything in it is the business's own: the menu, the texts, the logo and the colours come from its
 * settings, and from the owner's draft in the preview.
 */
export default async function LuftigLayout({ site, children }: { site: Awaited<ReturnType<typeof siteForRender>>; children: React.ReactNode }) {
  const { settings, c } = site;
  const [{ modules }, nav, paying] = await Promise.all([getTenant(), navFor(settings, site.modules), isStripeConfigured()]);
  const design = settings.design ?? {};
  const [pages, vipps, terms] = await Promise.all([
    // Not when the owner chose the shortcuts
    modules.pages && !design.footerLinks ? listFooterPages() : [],
    isVippsConfigured(),
    getOwnText("salgsbetingelser").catch(() => null),
  ]);
  const look = luftigLook(settings);
  const services = wordsFor(settings).Services;
  const links = liveLinks(nav?.items ?? DEFAULT_NAV, modules).map((l) => (l.href === "/behandlinger" && l.label === "Behandlinger" ? { ...l, label: services } : l));
  const hasCart = CART_PLUGINS.some((m) => modules[m]) && nav?.cart !== false;
  const socials = SOCIAL.flatMap((s) => (settings.social?.[s.key] ? [{ key: s.key, label: s.label, href: settings.social[s.key]! }] : []));
  // Asked about only when there is something to ask about: Google Analytics, or what the business itself
  // has written that it uses (copy «samtykke.tekst»)
  const asks = Boolean(settings.analytics?.gaId || settings.copy?.["samtykke.tekst"]?.trim());
  return (
    <>
      <div className="luftig" style={{ ...look.style, display: "contents" }}>
        {hasCart && c.FREE_SHIPPING_THRESHOLD != null && <div className="free-shipping">Gratis frakt over {c.FREE_SHIPPING_THRESHOLD} kr</div>}
        <Header
          brandName={c.BRAND_NAME}
          logo={c.LOGO}
          logoWide={design.logo === "bred"}
          links={links}
          cta={headerCta(nav, modules, c.BOOKING_URL)}
          shop={hasCart ? (paying ? "kurv" : isPathEnabled("/produkter", modules) ? "produkter" : null) : null}
          account={ACCOUNT_PLUGINS.some((m) => modules[m]) && nav?.account !== false}
          search={nav?.search && liveLinks([nav.search], modules)[0]}
          socials={socials}
          socialInHeader={Boolean(nav?.social)}
          note={nav?.note ?? ""}
          email={c.EMAIL}
          surface={surfaceLook(design.header, settings.brand?.themeColor)}
          menuWhite={look.menuWhite}
          edges={look.edges}
        />
      </div>
      <main className="flex-1" style={look.style}>
        {children}
      </main>
      <div className="luftig" style={{ ...look.style, display: "contents" }}>
        <Footer site={site} dark={look.footerDark} pages={pages} payment={paying && design.footerPayments !== false ? { vipps } : null} asks={asks} ownTerms={Boolean(terms)} />
        {asks && <Consent title={copyText(settings, "samtykke.tittel")} text={copyText(settings, "samtykke.tekst")} />}
      </div>
    </>
  );
}
