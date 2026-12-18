"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useHydrated } from "@/hooks/useHydrated";
import type { SocialKey, SurfaceLook } from "@/lib/tenant/site-design";
import type { SiteLink } from "@/lib/tenant/types";
import { externalLinkProps } from "@/lib/utils";
import { ArrowRight, Social } from "./icons";

/** What the header needs from the business (luftig/Layout.tsx) */
export interface LuftigHeaderProps {
  brandName: string;
  logo: string;
  /** The logo is a wide wordmark (SiteDesign.logo «bred») */
  logoWide: boolean;
  /** The menu; those with `wide` only in the menu on large screens */
  links: SiteLink[];
  cta: SiteLink | null;
  /** «kurv»: the cart; «produkter»: the shop cannot take payment yet, so the bag goes to the products */
  shop: "kurv" | "produkter" | null;
  account: boolean;
  /** Where the magnifying glass goes; missing = none */
  search?: SiteLink;
  socials: { key: SocialKey; label: string; href: string }[];
  /** The first of the social media in the header too (nav.social) */
  socialInHeader: boolean;
  /** A short line at the bottom of the menu on phones, such as where the business is */
  note: string;
  email: string;
  /** A background of its own (SiteDesign.header); missing = see-through */
  surface: SurfaceLook | null;
  /** The text on the menu is light, so the logo is made white there */
  menuWhite: boolean;
  /** The colours behind the browser's own edges (iPhone) */
  edges: { top: string; bottom: string; page: string; menu: string };
}

// Dark and coloured sections, where the header's text is white
const LIGHT_ZONES = "[data-header-dark]";

function BagIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8Z" />
      <path d="M9 10V6.5a3 3 0 0 1 6 0V10" strokeLinecap="round" />
    </svg>
  );
}

/** The cart, with the number of things in it */
function CartLink({ className }: { className: string }) {
  const hydrated = useHydrated();
  const total = useCart((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  // The cart lives in localStorage, so only show the count once we are in the browser
  const count = hydrated ? total : 0;
  return (
    <Link className={className} href="/handlekurv" aria-label={count ? `Handlekurv, ${count} varer` : "Handlekurv"} title="Handlekurv">
      <BagIcon />
      {count > 0 && <span className="cart-count">{count}</span>}
    </Link>
  );
}

/** The page a link goes to is the one that is open, or over it (not links to a section: «/#sortene») */
const isActive = (href: string, pathname: string) => href.startsWith("/") && href !== "/" && !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));

/** The header and the menu of the layout «Luftig» */
export default function Header({ brandName, logo, logoWide, links, cta, shop, account, search, socials, socialInHeader, note, email, surface, menuWhite, edges }: LuftigHeaderProps) {
  // The page is rendered at its inner address (/sites/<id>/…, src/proxy.ts) on the server; without the
  // prefix the header is drawn for the front page there too, as in the browser
  const pathname = usePathname().replace(/^\/sites\/[^/]+/, "") || "/";
  const isHome = pathname === "/";
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [onHero, setOnHero] = useState(isHome);
  const [light, setLight] = useState(isHome);

  // Transparent header only at the very top of the front page; white text over dark or coloured sections
  const paintHeader = useCallback(() => {
    const header = headerRef.current;
    if (!header) return;
    setOnHero(isHome && window.scrollY < 24);
    // Its middle on the screen: at the top of the page it may stand under the bar with free shipping
    const box = header.getBoundingClientRect();
    const y = box.top + box.height / 2;
    setLight(
      [...document.querySelectorAll(LIGHT_ZONES)].some((el) => {
        if (!el.getClientRects().length) return false;
        const r = el.getBoundingClientRect();
        return r.top <= y && r.bottom > y;
      })
    );
  }, [isHome]);

  // The colour shown when pulling past the top or bottom (iPhone): the hero's over it, the footer's under it.
  // On a short page, at the top and the bottom at once, the top's: the see-through header stands on it
  const paintEdges = useCallback(
    (force = false) => {
      const doc = document.documentElement;
      const nearBottom = window.scrollY + window.innerHeight > doc.scrollHeight - 160;
      const nearTop = window.scrollY < 160;
      const color = nearBottom && !nearTop ? edges.bottom : nearTop && isHome ? edges.top : edges.page;
      document.body.style.backgroundColor = color;
      if (force || nearTop || nearBottom) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
    },
    [isHome, edges.bottom, edges.top, edges.page]
  );

  useEffect(() => {
    let tick = false;
    const narrow = window.matchMedia("(max-width: 980px)");
    const onScroll = () => {
      paintHeader();
      if (tick) return;
      tick = true;
      requestAnimationFrame(() => {
        tick = false;
        paintEdges();
      });
    };
    // Run after the new page has rendered and scrolled, and again when the page has settled (on the
    // standard template the hero can still be moving into place right after the first render)
    const t = setTimeout(() => {
      paintHeader();
      paintEdges(true);
    }, 0);
    const settle = setTimeout(paintHeader, 300);
    window.addEventListener("load", paintHeader);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    narrow.addEventListener("change", onScroll);
    return () => {
      clearTimeout(t);
      clearTimeout(settle);
      window.removeEventListener("load", paintHeader);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      narrow.removeEventListener("change", onScroll);
    };
  }, [paintHeader, paintEdges]);

  const setMenu = useCallback(
    (open: boolean) => {
      setMenuOpen(open);
      document.body.classList.toggle("menu-open", open);
      if (open) {
        // The iPhone status bar follows the menu's colour while it is open
        document.body.style.backgroundColor = edges.menu;
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", edges.menu);
        requestAnimationFrame(() => {
          if (menuRef.current) menuRef.current.scrollTop = 0;
          menuRef.current?.focus({ preventScroll: true });
        });
      } else {
        setTimeout(() => paintEdges(true), 0);
      }
    },
    [paintEdges, edges.menu]
  );

  // Close the menu when the page changes
  useEffect(() => {
    document.body.classList.remove("menu-open");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on navigation
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      openRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, setMenu]);

  const mark = logo ? (
    <Image src={logo} alt="" width={logoWide ? 468 : 90} height={logoWide ? 32 : 80} priority />
  ) : (
    <span className="brand-name">{brandName}</span>
  );
  const brand = `brand${logo && logoWide ? " is-wide" : ""}`;
  const first = socialInHeader ? socials[0] : undefined;

  return (
    <>
      <header ref={headerRef} className={`site-header${onHero && !surface ? " is-hero" : ""}${(surface ? surface.dark : light) ? " is-light" : ""}`} id="header" data-edit="header" data-edit-only="" style={surface ? { background: surface.style.background, color: surface.style.color } : undefined}>
        <div className="wrap">
          <Link className={brand} href="/" aria-label={`${brandName} – til forsiden`}>
            {mark}
          </Link>
          <div className="header-right">
            <nav className="nav" aria-label="Hovedmeny" data-edit="nav" data-edit-only="">
              {links.map((l, i) => (
                <Link key={`${l.href}-${i}`} href={l.href} {...externalLinkProps(l.href)} className={isActive(l.href, pathname) ? "is-active" : undefined}>
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="header-icons">
              {first && (
                <a className="icon-btn" href={first.href} target="_blank" rel="noopener" aria-label={`${brandName} på ${first.label}`} title={first.label}>
                  <Social name={first.key} />
                </a>
              )}
              {search && (
                <Link className="icon-btn" href={search.href} aria-label={search.label} title={search.label}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <circle cx="10.5" cy="10.5" r="6.5" />
                    <path d="M15.5 15.5 21 21" />
                  </svg>
                </Link>
              )}
              {account && (
                <Link className="icon-btn" href="/konto" aria-label="Logg inn eller Min side" title="Logg inn eller Min side">
                  <User size={22} strokeWidth={1.6} aria-hidden />
                </Link>
              )}
              {shop === "kurv" && <CartLink className="icon-btn" />}
              {shop === "produkter" && (
                <Link className="icon-btn" href="/produkter" aria-label="Alle produkter" title="Alle produkter">
                  <BagIcon />
                </Link>
              )}
            </div>
            {cta && (
              <Link className="btn btn-line nav-cta" href={cta.href} {...externalLinkProps(cta.href)}>
                {cta.label}
              </Link>
            )}
          </div>
          {shop === "kurv" && <CartLink className="icon-btn cart-btn-mobile" />}
          <button ref={openRef} className="menu-btn" aria-label="Åpne meny" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenu(true)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M3 8h18M3 16h18" />
            </svg>
          </button>
        </div>
      </header>

      <div ref={menuRef} className={`menu${menuOpen ? " is-open" : ""}${menuWhite ? " has-white" : ""}`} id="menu" role="dialog" aria-modal="true" aria-label="Meny" tabIndex={-1}>
        <div className="menu-top">
          <Link className={brand} href="/" aria-label={`${brandName} – til forsiden`} onClick={() => setMenu(false)}>
            {mark}
          </Link>
          <button className="menu-btn menu-close" aria-label="Lukk meny" onClick={() => setMenu(false)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        <nav className="menu-links" aria-label="Meny">
          {links
            .filter((l) => !l.wide)
            .map((l, i) => (
              <Link key={`${l.href}-${i}`} href={l.href} {...externalLinkProps(l.href)} onClick={() => setMenu(false)}>
                {l.label} <ArrowRight />
              </Link>
            ))}
          {account && (
            <Link href="/konto" onClick={() => setMenu(false)}>
              Min side <ArrowRight />
            </Link>
          )}
        </nav>
        {cta && (
          <Link className="btn btn-line menu-cta" href={cta.href} {...externalLinkProps(cta.href)} onClick={() => setMenu(false)}>
            {cta.label}
          </Link>
        )}
        <div className="menu-foot">
          <div className="menu-meta">
            <span>{note}</span>
            {email && <a href={`mailto:${email}`}>{email}</a>}
          </div>
          {socials.length > 0 && (
            <div className="menu-social">
              {socials.map((s) => (
                <a key={s.key} href={s.href} target="_blank" rel="noopener" aria-label={s.label}>
                  <Social name={s.key} />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
