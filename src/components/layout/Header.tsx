"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Menu,
  X,
  User,
  CalendarCheck,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/useCart";
import { useHydrated } from "@/hooks/useHydrated";
import { cn, externalLinkProps } from "@/lib/utils";
import { DEFAULT_NAV, headerCta, liveLinks, type SocialKey } from "@/lib/tenant/site-design";
import { ACCOUNT_PLUGINS, CART_PLUGINS } from "@/plugins/registry";
import SocialIcon from "./SocialIcon";
import type { TenantModules, TenantSettings } from "@/lib/tenant/types";
import type { SurfaceLook } from "@/lib/tenant/site-design";

// Desktop and mobile menu: the business's own (settings.nav, Admin → Nettside → Rediger → Meny), or the
// functions' pages it has switched on (DEFAULT_NAV)

/** What the header needs from the business (from its server component) */
export interface HeaderSite {
  BRAND_NAME: string;
  LOGO: string;
  BOOKING_URL: string;
  FREE_SHIPPING_THRESHOLD: number | null;
  modules: TenantModules;
  /** The menu the owner made; missing = the default links */
  nav?: TenantSettings["nav"];
  /** The header's own background (standard template); missing = see-through over the hero */
  look?: SurfaceLook | null;
  /** Social media as small icons, when the owner chose it (nav.social, Ryan 2026-11-26) */
  socials?: { key: SocialKey; label: string; href: string }[];
  /** The logo is a wide wordmark (SiteDesign.logo «bred») */
  logoWide?: boolean;
  /** The industry's word for /behandlinger when the menu has the default name: «Tjenester» for a salon (words.ts) */
  servicesLabel?: string;
}

export default function Header({ site }: { site: HeaderSite }) {
  const { BRAND_NAME, LOGO, BOOKING_URL, FREE_SHIPPING_THRESHOLD, modules, nav, look, socials = [], logoWide = false, servicesLabel } = site;
  const mainLinks = liveLinks(nav?.items ?? DEFAULT_NAV, modules).map((l) => ({
    name: servicesLabel && l.href === "/behandlinger" && l.label === "Behandlinger" ? servicesLabel : l.label,
    href: l.href,
    wide: l.wide,
  }));
  // The cart is the shop's (`cart` in its manifest). The account (`account`) (log in, Min side) is there when there is something in it: orders,
  // the club membership, booked appointments or courses signed up for. The owner can hide either (Meny in
  // the website builder).
  const hasCart = CART_PLUGINS.some((m) => modules[m]) && nav?.cart !== false;
  const hasAccount = ACCOUNT_PLUGINS.some((m) => modules[m]) && nav?.account !== false;
  const cta = headerCta(nav, modules, BOOKING_URL);
  const hasBooking = Boolean(cta);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Start white on the home page, where the hero image is behind the header on load. The finished page is made
  // at the address behind the rewrite (/sites/<id>, src/proxy.ts): without it the logo and the menu were dark in
  // the HTML, and stayed dark over the picture, since React does not correct classes when it takes over a page
  const [darkUnderHeader, setDarkUnderHeader] = useState(pathname === "/" || /^\/sites\/[^/]+$/.test(pathname));
  // The business's own light colour behind it (a light hero): the button in the header is dark there, not in that colour
  const [brandLightUnder, setBrandLightUnder] = useState(false);
  // Select the number itself (not the totalItems function), so the badge updates with the cart
  const cartTotal = useCart((state) => state.items.reduce((sum, i) => sum + i.quantity, 0));
  const hydrated = useHydrated();
  // The cart lives in localStorage, so only show the count once we are in the browser
  const totalItems = () => (hydrated ? cartTotal : 0);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      // The header is see-through: switch to white text while a dark surface
      // (marked with data-header-dark, e.g. the hero image or the footer) is behind it
      const behind = [...document.querySelectorAll("[data-header-dark]")].some((el) => {
        const r = el.getBoundingClientRect();
        return r.top < 64 && r.bottom > 32;
      });
      setDarkUnderHeader(behind);
      setBrandLightUnder(
        [...document.querySelectorAll("[data-header-brand-light]")].some((el) => {
          const r = el.getBoundingClientRect();
          return r.top < 64 && r.bottom > 32;
        }),
      );
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    // Also when the page's content arrives or changes after the header (a page that is streamed in, or
    // drawn again in the owner's preview): the hero may not have been there at the first look
    const resized = new ResizeObserver(onScroll);
    resized.observe(document.body);
    return () => {
      window.removeEventListener("scroll", onScroll);
      resized.disconnect();
    };
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const solidHeader = menuOpen;
  // A header with its own background: always that, with text that is readable on it
  const overHero = look ? look.dark && !solidHeader : darkUnderHeader && !solidHeader;
  const navLink = cn(
    "px-4 py-2 text-sm font-medium tracking-wider uppercase transition-colors",
    overHero
      ? "text-white/90 hover:text-white"
      : "text-muted-foreground hover:text-foreground"
  );
  const iconButton = cn(overHero && "text-white hover:bg-white/15 hover:text-white");

  // Close the mobile menu when any link inside it is followed.
  const closeOnLink = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
  };

  return (
    <>
      {/* Announcement bar – scrolls away, the header below stays */}
      {hasCart && FREE_SHIPPING_THRESHOLD != null && (
        <div className="bg-footer text-footer-foreground text-center py-2 px-4 text-[11px] sm:text-xs tracking-widest uppercase print:hidden">
          Gratis frakt over {FREE_SHIPPING_THRESHOLD} kr
        </div>
      )}

      <header
        data-edit="header"
        data-edit-only
        className={cn(
          "sticky top-0 z-50 w-full transition-[background-color,backdrop-filter] duration-300 print:hidden",
          // Scrolled over the page (not a dark hero): the site's own background, so the page does not show
          // through the logo and the menu (Ryan 2026-11-30, from the customer test on a phone)
          solidHeader ? "bg-background" : scrolled && !look && !darkUnderHeader ? "bg-background/95" : "bg-transparent",
          scrolled && !look && "backdrop-blur-md"
        )}
        style={look && !solidHeader ? (look.style as React.CSSProperties) : undefined}
      >
        <div className="container mx-auto px-4">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Logo */}
            <Link href="/" className="flex items-center shrink-0" aria-label={`${BRAND_NAME} – forside`}>
              {LOGO ? (
                <Image
                  src={LOGO}
                  alt={BRAND_NAME}
                  width={logoWide ? 468 : 90}
                  height={logoWide ? 32 : 80}
                  className={cn(
                    // A wide wordmark is low (SiteDesign.logo «bred», Ryan 2026-11-26)
                    logoWide ? "h-3.5 w-auto md:h-4" : "h-12 w-auto",
                    "transition-[filter] duration-300",
                    overHero && "brightness-0 invert"
                  )}
                  priority
                />
              ) : (
                <span className={cn("font-serif text-2xl", overHero && "text-white")}>{BRAND_NAME}</span>
              )}
            </Link>

            {/* Desktop navigation */}
            <nav data-edit="nav" data-edit-only className="hidden lg:flex items-center gap-1">
              {mainLinks.map((link, i) => (
                <Link key={`${link.href}-${i}`} href={link.href} {...externalLinkProps(link.href)} className={navLink}>
                  {link.name}
                </Link>
              ))}
            </nav>

            {/* Desktop actions */}
            <div className="hidden lg:flex items-center gap-1">
              {hasBooking && (
                <Button
                  size="sm"
                  asChild
                  data-edit="navCta"
                  data-edit-only
                  className={cn(
                    "tracking-wider uppercase text-xs mr-2 px-4",
                    overHero && "bg-white text-black hover:bg-white/90",
                    !overHero && brandLightUnder && !solidHeader && "bg-[var(--foreground)] text-[var(--background)] hover:opacity-90"
                  )}
                >
                  <Link href={cta!.href} {...externalLinkProps(cta!.href)}>
                    {cta!.href === BOOKING_URL && <CalendarCheck className="h-4 w-4 mr-1.5" />}
                    {cta!.label}
                  </Link>
                </Button>
              )}

              {socials.map((s) => (
                <Button key={s.key} variant="ghost" size="icon" className={cn("hidden lg:inline-flex", iconButton)} asChild>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" title={s.label}>
                    <SocialIcon name={s.key} className="h-5 w-5" />
                    <span className="sr-only">{`${BRAND_NAME} på ${s.label}`}</span>
                  </a>
                </Button>
              ))}

              {hasAccount && (
                <Button variant="ghost" size="icon" className={iconButton} asChild>
                  <Link href="/konto" title="Logg inn eller Min side">
                    <User className="h-5 w-5" />
                    <span className="sr-only">Logg inn eller Min side</span>
                  </Link>
                </Button>
              )}

              {hasCart && (
                <Button variant="ghost" size="icon" className={cn("relative", iconButton)} asChild>
                  <Link href="/handlekurv">
                    <ShoppingBag className="h-5 w-5" />
                    {totalItems() > 0 && (
                      <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center">
                        {totalItems()}
                      </span>
                    )}
                    <span className="sr-only">Handlekurv</span>
                  </Link>
                </Button>
              )}
            </div>

            {/* Mobile: toggles the dropdown menu below */}
            <Button
              variant="ghost"
              size="icon"
              className={cn("lg:hidden relative", iconButton)}
              aria-expanded={menuOpen}
              aria-controls="mobilmeny"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              {hasCart && !menuOpen && totalItems() > 0 && (
                <span className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />
              )}
              <span className="sr-only">{menuOpen ? "Lukk meny" : "Meny"}</span>
            </Button>
          </div>

        </div>

        {/* Mobile dropdown menu. The dimmed area below the panel closes it. */}
        {menuOpen && (
          <div
            id="mobilmeny"
            className="lg:hidden absolute inset-x-0 top-full h-dvh bg-black/30 animate-in fade-in-0 duration-200"
            onClick={(e) => e.target === e.currentTarget && setMenuOpen(false)}
          >
            <nav
              aria-label="Meny"
              onClick={closeOnLink}
              className="border-t border-b bg-background shadow-lg animate-in slide-in-from-top-2 duration-200"
            >
              <div className="container mx-auto px-4 pb-5">
                <ul>
                  {mainLinks.filter((l) => !l.wide).map((link, i) => (
                    <li key={`${link.href}-${i}`} className="border-b border-border/70">
                      <Link
                        href={link.href}
                        {...externalLinkProps(link.href)}
                        className="flex items-center justify-between py-4 font-serif text-2xl"
                      >
                        {link.name}
                        <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>

                {hasBooking && (
                  <Button asChild size="lg" className="mt-5 w-full tracking-wider uppercase">
                    <Link href={cta!.href} {...externalLinkProps(cta!.href)}>
                      {cta!.href === BOOKING_URL && <CalendarCheck className="mr-2 h-4 w-4" />}
                      {cta!.label}
                    </Link>
                  </Button>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  {hasAccount && (
                    <Link
                      href="/konto"
                      className="flex flex-col items-center gap-1.5 rounded-lg py-2 hover:bg-secondary hover:text-foreground"
                    >
                      <User className="h-5 w-5" aria-hidden />
                      Min side
                    </Link>
                  )}
                  {hasCart && (
                    <Link
                      href="/handlekurv"
                      className="flex flex-col items-center gap-1.5 rounded-lg py-2 hover:bg-secondary hover:text-foreground"
                    >
                      <span className="relative">
                        <ShoppingBag className="h-5 w-5" aria-hidden />
                        {totalItems() > 0 && (
                          <span className="absolute -top-2 -right-3 h-5 min-w-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">
                            {totalItems()}
                          </span>
                        )}
                      </span>
                      Handlekurv
                    </Link>
                  )}
                </div>
              </div>
            </nav>
          </div>
        )}
      </header>
    </>
  );
}
