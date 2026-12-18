import Link from "next/link";
import PixelFlower from "@/components/brand/PixelFlower";
import PaymentLogos from "@/components/layout/PaymentLogos";
import { isPathEnabled } from "@/lib/tenant/modules";
import type { siteForRender } from "@/lib/tenant/render";
import { DEFAULT_FOOTER_LINKS, liveLinks, SOCIAL } from "@/lib/tenant/site-design";
import { wordsFor } from "@/lib/tenant/words";
import { externalLinkProps } from "@/lib/utils";
import ConsentOpenButton from "./ConsentOpenButton";

/** «12 34 56 78» → «+4712345678», for a link that calls */
const dial = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, "");
  return /^\d{8}$/.test(digits) ? `+47${digits}` : digits;
};

interface Props {
  site: Awaited<ReturnType<typeof siteForRender>>;
  dark: boolean;
  /** Pages written in Admin → Sider that should be linked here */
  pages: { slug: string; title: string }[];
  /** The payment logos, when they are shown; `vipps` when it is switched on */
  payment: { vipps: boolean } | null;
  /** There is a cookie banner to open again */
  asks: boolean;
  /** The business has written its own terms, with shipping and returns in them */
  ownTerms: boolean;
}

/**
 * The footer of the layout «Luftig», with what the business chose under «Footer». Everything it needs is
 * fetched in Layout.tsx, so it arrives in one piece with the page.
 */
export default function Footer({ site, dark, pages, payment, asks, ownTerms }: Props) {
  const { settings, modules, c } = site;
  const design = settings.design ?? {};
  const services = wordsFor(settings).Services;
  const links = (design.footerLinks ? liveLinks(design.footerLinks, modules) : DEFAULT_FOOTER_LINKS.filter((l) => isPathEnabled(l.href, modules))).map((l) =>
    l.href === "/behandlinger" && l.label === "Behandlinger" ? { ...l, label: services } : l
  );
  const member = modules.club && design.footerMember !== false;
  const socials = SOCIAL.filter((s) => settings.social?.[s.key]);
  const lines = (design.footerText?.trim() ? design.footerText.split("\n") : c.ADDRESS.split(",")).map((l) => l.trim()).filter(Boolean);
  // So has one that sends its terms to a page of its own (settings.redirects)
  const hideReturns = ownTerms || settings.redirects?.some((r) => r.from === "/salgsbetingelser");
  return (
    <footer className="site-footer" data-header-dark={dark || undefined} data-edit="footer" data-edit-only="">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            {design.footerLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a logo of any shape (often SVG), sized by width
              <img src={design.footerLogo} alt={c.BRAND_NAME} />
            ) : c.LOGO ? (
              // eslint-disable-next-line @next/next/no-img-element -- as above
              <img src={c.LOGO} alt={c.BRAND_NAME} className={dark ? "is-white" : undefined} />
            ) : (
              <span className="brand-name">{c.BRAND_NAME}</span>
            )}
            {lines.length > 0 && (
              <p>
                {lines.map((l, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {l}
                  </span>
                ))}
              </p>
            )}
          </div>
          {(links.length > 0 || pages.length > 0 || member) && (
            <div className="foot-col">
              <span className="label">{design.footerLinksTitle || "Snarveier"}</span>
              {links.map((l, i) => (
                <Link key={`${l.href}-${i}`} href={l.href} {...externalLinkProps(l.href)}>
                  {l.label}
                </Link>
              ))}
              {pages.map((p) => (
                <Link key={p.slug} href={`/${p.slug}`}>
                  {p.title}
                </Link>
              ))}
              {member && <Link href="/kundeklubb#bli-medlem">Bli medlem</Link>}
            </div>
          )}
          {(c.EMAIL || c.PHONE) && (
            <div className="foot-col">
              <span className="label">Kontakt</span>
              {c.EMAIL && <a href={`mailto:${c.EMAIL}`}>{c.EMAIL}</a>}
              {c.PHONE && <a href={`tel:${dial(c.PHONE)}`}>{c.PHONE}</a>}
            </div>
          )}
          {socials.length > 0 && (
            <div className="foot-col" data-edit="social" data-edit-only="">
              <span className="label">Følg oss</span>
              {socials.map((s) => (
                <a key={s.key} href={settings.social![s.key]} target="_blank" rel="noopener">
                  {s.label.replace(" (Twitter)", "")}
                </a>
              ))}
            </div>
          )}
        </div>
        {payment && (
          <div className="foot-pay">
            <PaymentLogos vipps={payment.vipps} />
          </div>
        )}
        <div className="foot-base">
          <span>{`© ${new Date().getFullYear()} ${c.BRAND_NAME}${c.ORG_NUMBER ? ` · Org.nr. ${c.ORG_NUMBER}` : ""}`}</span>
          {/* Plain links: they may be sent on to pages of the business's own (settings.redirects) */}
          <span>
            {isPathEnabled("/salgsbetingelser", modules) && (
              <>
                <a href="/salgsbetingelser">Salgsvilkår</a> ·{" "}
              </>
            )}
            {!hideReturns && isPathEnabled("/frakt-og-retur", modules) && (
              <>
                <a href="/frakt-og-retur">Frakt og retur</a> ·{" "}
              </>
            )}
            <a href="/personvern">Personvern</a>
            {asks && (
              <>
                {" "}
                · <ConsentOpenButton />
              </>
            )}
          </span>
        </div>
      </div>
      <div className="foot-credit">
        {/* With Tuli's pixel flower, without the company name (Ryan 2026-11-28) */}
        <div className="wrap" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          Nettside laget av
          <a href="https://tuli.no" target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <PixelFlower size={17} />
            <strong>Tuli.no</strong>
          </a>
        </div>
      </div>
    </footer>
  );
}
