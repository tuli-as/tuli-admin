"use client";

import type { Area } from "@/lib/auth/roles";
import type { AdminMode } from "@/lib/tenant/admin-mode";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { forgetPrefetched, isAdminPage, prefetchPage, prefetchedAge } from "@/components/admin/prefetch";
import AdminNav, { MobileTabs, pagesAhead } from "./AdminNav";
import { desktopOnly, notInApp } from "./desktop-only";
import { Monitor } from "lucide-react";
import type { TenantModules } from "@/lib/tenant/types";
import { MENU_COOKIE } from "./menu-cookie";
import { PendingPath } from "./pending-path";
import PixelFlower from "@/components/brand/PixelFlower";

// The frame around the admin (Ryan 2026-11-21). On wide screens: a green header across the top with the
// business on the left (always whole, also when the menu is narrow), the button that makes the menu
// narrow, and the public site and the profile on the right; below it the menu and the page sheet. The
// menu is wide with names, or narrow with only the icons. The choice is kept in a cookie, read by the
// layout, so the page is drawn the same way on the server and does not jump on load. On phones and
// tablets: the business and the profile at the top, and a bar with the main pages at the bottom, as in
// an app.
//
// Changing page: the menu moves to the page that was clicked at once, and the page itself comes at once
// when it was fetched ahead (the pointer rested on the link, or it is one of the main pages). Otherwise
// a thin line runs along the top of the sheet while the page that is open stays until the next one is
// ready. The new page fades in. No placeholder is flashed in between.

/** Pages that make the menu narrow while they are open */
const ROOMY = ["/admin/nettside/rediger"];

export default function AdminRail({
  narrow: initialNarrow,
  modules,
  selfServe,
  servicesLabel,
  areas,
  business,
  headerEnd,
  headerCenter,
  menuEnd,
  mobileHeader,
  inApp = false,
  children,
}: {
  /** In the Tuli app (TuliMobil in the user agent): some pages are not for the app (desktop-only.ts) */
  inApp?: boolean;
  /** In the middle of the header: the search (Ryan 2026-11-29) */
  headerCenter?: React.ReactNode;
  narrow: boolean;
  modules: TenantModules;
  selfServe: AdminMode;
  servicesLabel?: string;
  /** The areas the person's role opens (src/lib/auth/roles.ts) */
  areas?: Area[];
  /** The business's logo and name, at the top left */
  business: React.ReactNode;
  /** At the top right: the public site and the profile */
  headerEnd: React.ReactNode;
  /** At the bottom of the wide menu */
  menuEnd: React.ReactNode;
  /** The dark bar phones and tablets have at the top */
  mobileHeader: React.ReactNode;
  /** The page */
  children: React.ReactNode;
}) {
  const [chosenNarrow, setNarrow] = useState(initialNarrow);
  const pathname = usePathname();
  // Pages that need the room (the website editor, Ryan 2026-11-22) make the menu narrow while they are
  // open, without changing the choice that is kept; the button can still show the names there
  const roomy = ROOMY.some((path) => pathname.startsWith(path));
  const [wideHere, setWideHere] = useState<string | null>(null);
  const narrow = roomy ? wideHere !== pathname : chosenNarrow;
  const toggle = () => {
    if (roomy) return setWideHere(narrow ? pathname : null);
    const next = !chosenNarrow;
    setNarrow(next);
    document.cookie = `${MENU_COOKIE}=${next ? "smal" : "bred"}; path=/admin; max-age=31536000; samesite=lax`;
  };
  const label = narrow ? "Vis navnene i menyen" : "Gjør menyen smal";
  const Icon = narrow ? ChevronRight : ChevronLeft;
  const pendingPath = usePendingNavigation();
  usePagesAhead(modules, selfServe, areas);

  return (
    <PendingPath.Provider value={pendingPath}>
      {mobileHeader}

      {/* Three columns, so the search stands in the middle of the window whatever is on each side */}
      <div className="hidden h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 pl-5 pr-4 text-white print:hidden lg:grid">
        <div className="flex min-w-0 items-center gap-3">
          {business}
          <button
            type="button"
            onClick={toggle}
            aria-label={label}
            title={label}
            aria-expanded={!narrow}
            className="admin-glass grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/80 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="flex justify-center">{headerCenter}</div>
        <div className="flex min-w-0 items-center justify-end gap-2">{headerEnd}</div>
      </div>

      <div className="lg:flex lg:min-h-0 lg:flex-1 lg:overflow-hidden">
        {/* The menu scrolls between the sheet's round corners (26 px at the top, 12 + 26 px at the bottom),
            so the chosen page always meets the sheet where its edge is straight */}
        <aside
          data-meny={narrow ? "smal" : "bred"}
          className={cn(
            "group/rail relative hidden min-h-0 shrink-0 flex-col overflow-hidden pt-[26px] text-white transition-[width] duration-200 print:hidden lg:flex",
            narrow ? "w-[84px] pb-[38px]" : "w-[224px] pb-5"
          )}
        >
          <AdminNav modules={modules} selfServe={selfServe} servicesLabel={servicesLabel} areas={areas} variant="rail" narrow={narrow} />
          {/* Narrow: only the pixel flower, as the mark of «Drevet av tuli.» (Ryan 2026-11-28) */}
          {narrow ? (
            <a href="https://tuli.no" target="_blank" rel="noreferrer" aria-label="Drevet av Tuli" title="Drevet av Tuli" className="mt-auto flex shrink-0 justify-center border-t border-white/10 pt-3 opacity-90 hover:opacity-100">
              <PixelFlower size={34} />
            </a>
          ) : (
            <div className="mt-auto shrink-0 border-t border-white/10 pt-3">{menuEnd}</div>
          )}
        </aside>

        {/* The page sheet: on wide screens it fills the space beside the menu and scrolls on its own */}
        {/* overflow-clip on phones: it cuts the line at the round corners without making the sheet a scroll
            container, so what sticks to the bottom of the window (the save bars) still does */}
        <div className="relative flex min-h-[calc(100dvh-64px)] min-w-0 flex-1 flex-col overflow-clip rounded-t-[22px] bg-background lg:mb-3 lg:mr-3 lg:min-h-0 lg:overflow-hidden lg:rounded-[26px] print:m-0 print:h-auto print:overflow-visible print:rounded-none">
          {pendingPath && <div className="admin-fremdrift" role="status" aria-label="Laster siden" />}
          {/* A new page fades in (the key makes it a new element for each address) */}
          <div key={pathname} className={cn("admin-side-inn min-h-0 flex-1 flex-col", inApp && notInApp(pathname) ? "hidden" : desktopOnly(pathname) ? "hidden lg:flex" : "flex")}>
            {children}
          </div>
          {inApp && notInApp(pathname) && (
            <div className="flex flex-1 flex-col items-center justify-center px-8 pb-[calc(var(--admin-faner)+2rem)] pt-16 text-center">
              <span className="glass-rad grid h-14 w-14 place-items-center rounded-2xl text-primary" aria-hidden>
                <Monitor className="h-6 w-6" />
              </span>
              <h1 className="mt-5 text-2xl">Ikke i appen</h1>
              <p className="mt-2 max-w-xs text-sm text-muted-foreground">Abonnementet hos Tuli ordnes ikke i appen. Logg inn på nettsiden din i en nettleser for å se eller endre det.</p>
            </div>
          )}
          {/* Editing the website and setting things up are for a larger screen (Ryan 2026-11-28) */}
          {desktopOnly(pathname) && !(inApp && notInApp(pathname)) && (
            <div className="flex flex-1 flex-col items-center justify-center px-8 pb-[calc(var(--admin-faner)+2rem)] pt-16 text-center lg:hidden">
              <span className="glass-rad grid h-14 w-14 place-items-center rounded-2xl text-primary" aria-hidden>
                <Monitor className="h-6 w-6" />
              </span>
              <h1 className="mt-5 text-2xl">Bruk en større skjerm</h1>
              <p className="mt-2 max-w-xs text-sm text-muted-foreground">Nettsiden og oppsettet gjør du på en datamaskin eller et nettbrett liggende. Alt det daglige kan du gjøre her.</p>
            </div>
          )}
        </div>
      </div>

      <MobileTabs modules={modules} selfServe={selfServe} servicesLabel={servicesLabel} areas={areas} inApp={inApp} />
    </PendingPath.Provider>
  );
}

/**
 * The admin page a click on a link is loading, until the address has changed. Next gives no event for
 * this, so clicks on links to other admin pages are noted here; what was noted counts only while the
 * address is still the one the click was made on (and at most eight seconds, if nothing came of it).
 *
 * A page that shows within a moment of the click came from what was fetched ahead, which can be up to
 * five minutes old. Unless it was fetched just now, fresh data is fetched right after (router.refresh
 * swaps it in without a flash), so the page is at once and never left old.
 */
function usePendingNavigation(): string | null {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}?${search}`;
  const hereRef = useRef(here);
  const click = useRef<{ href: string; at: number } | null>(null);
  const [nav, setNav] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    hereRef.current = here;
    const last = click.current;
    click.current = null;
    if (!last || performance.now() - last.at > 150) return;
    const age = prefetchedAge(last.href);
    if (age === null || age > 15_000) {
      // The refresh empties Next's store of pages; the menu's pages are fetched again below (usePagesAhead)
      forgetPrefetched();
      router.refresh();
    }
  }, [here, router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      const href = url.pathname + url.search;
      // Other sites, the public pages, the login page and files (the CSV exports) load on their own
      if (url.origin !== window.location.origin || !isAdminPage(href)) return;
      if (href === window.location.pathname + window.location.search) return;
      click.current = { href: link.getAttribute("href") ?? href, at: performance.now() };
      setNav({ from: hereRef.current, to: url.pathname });
      clearTimeout(timer);
      timer = setTimeout(() => setNav(null), 8000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(timer);
    };
  }, []);

  return nav && nav.from === here ? nav.to : null;
}

/**
 * The pages in the menu are fetched ahead, one at a time, when the browser has nothing else to do after
 * a change of page (each at most once a minute), so a click in the menu shows the page at once, also
 * where there is no pointer to rest on a link: on phones, and in the coming apps. Measured 2026-11-21: a
 * page takes 15–40 ms on the server, but a quarter of a second with the trip there and back.
 */
function usePagesAhead(modules: TenantModules, selfServe: AdminMode, areas?: Area[]) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const pages = pagesAhead(modules, selfServe, areas).filter((href) => href !== pathname);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let i = 0;
    // One every 150 ms, so they do not stand in the way of what the user does next; stops on a change of page
    const next = () => {
      if (i >= pages.length) return;
      prefetchPage(router, pages[i++], 60_000);
      timer = setTimeout(next, 150);
    };
    // Safari has no requestIdleCallback
    const idle = typeof window.requestIdleCallback === "function";
    const id = idle ? window.requestIdleCallback(next, { timeout: 3000 }) : window.setTimeout(next, 1200);
    return () => {
      if (idle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
      clearTimeout(timer);
    };
  }, [router, pathname, modules, selfServe, areas]);
}
