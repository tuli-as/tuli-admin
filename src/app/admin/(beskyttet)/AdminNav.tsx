"use client";

import type { AdminMode } from "@/lib/tenant/admin-mode";
import Link from "@/components/admin/Link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Ellipsis, BarChart3, Blocks, ChevronDown, Globe, House, Megaphone, PencilLine, Settings, Settings2, Store, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { isPathEnabled } from "@/lib/tenant/modules";
import { canOpen, type Area } from "@/lib/auth/roles";
import type { TenantModules } from "@/lib/tenant/types";
import { withPluginItems, type AdminMenuItem, type MenuEntry } from "@/plugins/admin";
import { CUSTOMER_PLUGINS } from "@/plugins/registry";
import { usePendingPath } from "./pending-path";
import { desktopOnly } from "./desktop-only";
import { usePillPress } from "@/components/admin/pill-press";
import { haptic } from "@/components/app/bridge";
import AppSwitch from "@/components/app/AppSwitch";

type Module = keyof TenantModules;
type Item = AdminMenuItem;

// The menu (Ryan 2026-11-22): Hjem and Oversikt (the functions; named so 2026-11-28), then the website (a drop-down with its pages and
// the blog), and under it what the business has switched on: Salg and Markedsføring as drop-downs, the till, booking, courses and journal on their own, and
// Markedsføring. Statistikk and Innstillinger last, always there. A new business sees only what it can
// use, and a drop-down remembers whether it was left open or closed in this browser.
const HAS_CUSTOMERS: Module[] = [...CUSTOMER_PLUGINS];

/** The pages under Innstillinger (innstillinger/page.tsx shows them as cards) */
const SETTINGS_PAGES = ["/admin/bedriften", "/admin/betaling", "/admin/tilganger", "/admin/abonnement"];

// Each function's pages come from its plugin (src/plugins/<id>/admin.ts) and stand where its placeholder is, so
// the menu is the one Ryan chose (docs/plugins.md, fase 2).
const layout: { label?: string; items: MenuEntry<Item>[] }[] = [
  {
    items: [
      { href: "/admin", label: "Hjem", icon: House, primary: 1 },
      { href: "/admin/funksjoner", label: "Oversikt", icon: Blocks, selfServe: true, primary: 9 },
    ],
  },
  {
    items: [
      {
        href: "/admin/nettside",
        label: "Nettside",
        icon: Globe,
        selfServe: true,
        builder: true,
        primary: 8,
        children: [
          { href: "/admin/nettside/rediger", label: "Rediger", icon: PencilLine, selfServe: true, builder: true },
          // The pages and functions of the website, each on or off (Ryan 2026-11-29)
          { href: "/admin/nettside/innstillinger", label: "Innstillinger", icon: Settings2, selfServe: true, builder: true },
          { plugin: "pages" },
          { plugin: "blog" },
        ],
      },
      // What the business has switched on, each a drop-down without a page of its own, under the website
      // (Ryan 2026-11-22). Each shows only while one of its pages does.
      {
        // Everything that is sold, together (Ryan 2026-11-28: «Butikk», «Nettbutikk» and «Nettordrer» were
        // three words for one place): in the order the work is done, the shop's own pages first, and the
        // shipping here, not under Innstillinger, since it is only for the shop. The till is its own item.
        href: "#salg",
        label: "Salg",
        icon: Store,
        section: true,
        overview: "/admin/butikk",
        children: [
          { plugin: "shop" },
          { plugin: "discountCodes" },
          { plugin: "giftCards" },
        ],
      },
      // The appointments, the price list and the courses each stand on their own (Ryan 2026-11-28: under «Studio»
      // they were hard to find), each only while it is switched on. The till comes before them and the journal
      // after: their place is in their manifests (`place`)
      { plugin: "booking" },
      { plugin: "treatments" },
      { plugin: "courses" },
      // Plugins without a place of their own in the menu (from other companies, docs/plugins.md)
      { rest: true },
      {
        href: "#markedsforing",
        label: "Markedsføring",
        icon: Megaphone,
        section: true,
        overview: "/admin/markedsforing",
        children: [
          { href: "/admin/kunder", label: "Kunder", icon: Users, needsAny: HAS_CUSTOMERS, primary: 6 },
          { plugin: "club" },
          { plugin: "newsletter" },
          // Offers on products, services and gift cards alike, so with the marketing, not the salon (Ryan 2026-11-28)
          { plugin: "campaigns" },
        ],
      },
      // The VAT report is a report: under the statistics, which is always there
      { href: "/admin/statistikk", label: "Statistikk", icon: BarChart3, primary: 10, children: [{ plugin: "vatReport" }] },
      { href: "/admin/innstillinger", label: "Innstillinger", icon: Settings, also: SETTINGS_PAGES },
    ],
  },
];

const groups: { label?: string; items: Item[] }[] = layout.map((g) => ({ ...g, items: withPluginItems(g.items, layout.flatMap((x) => x.items)) }));

// Also only what the person's role opens (src/lib/auth/roles.ts, Ryan 2026-11-29)
const shows = (item: Item, modules: TenantModules, selfServe: AdminMode, areas?: readonly Area[]) =>
  (!areas || !item.href.startsWith("/") || canOpen(item.href, areas)) &&
  isPathEnabled(item.href, modules) && (!item.selfServe || Boolean(selfServe)) && (!item.builder || selfServe === true) && (!item.needsAny || item.needsAny.some((m) => modules[m]));

/**
 * Only what the business has switched on (src/lib/tenant/modules.ts); empty groups are left out. A
 * drop-down keeps only the pages that show; when its own page does not (a business set up by Tuli has
 * no Nettside page), its pages stand in the menu on their own.
 */
export function visibleGroups(modules: TenantModules, selfServe: AdminMode, servicesLabel?: string, areas?: readonly Area[]) {
  return withServicesLabel(groups, servicesLabel)
    .map((group) => ({
      label: group.label,
      items: group.items.flatMap((item): Item[] => {
        const named = (x: Item): Item => (selfServe && x.selfServeLabel ? { ...x, label: x.selfServeLabel } : x);
        const children = item.children?.filter((c) => shows(c, modules, selfServe, areas)).map(named);
        // A section shows while one of its pages does; with an overview of its own (Salg, Ryan
        // 2026-11-24) it is a page like Nettside for a business that signed up itself
        if (item.section) {
          if (!children?.length) return [];
          return [selfServe && item.overview ? { ...item, href: item.overview, section: undefined, children } : { ...item, children }];
        }
        if (!shows(item, modules, selfServe, areas)) return children ?? [];
        return [{ ...item, children: children?.length ? children : undefined }];
      }),
    }))
    .filter((group) => group.items.length > 0);
}

/** «Behandlinger» named the business's way (a salon has «Tjenester») */
function withServicesLabel<G extends { items: Item[] }>(list: G[], label?: string): G[] {
  if (!label) return list;
  const rename = (x: Item): Item => (x.servicesLabel ? { ...x, label } : x);
  return list.map((g) => ({ ...g, items: g.items.map((i) => ({ ...rename(i), children: i.children?.map(rename) })) }));
}

const under = (href: string, current: string) => current === href || current.startsWith(`${href}/`);
const ALL_HREFS = groups.flatMap((group) => group.items.flatMap((item) => [item.href, ...(item.children ?? []).map((c) => c.href)]));
/** The chosen page; a page with a page of its own in the menu under it (Nettside → Rediger) gives way to it there */
const isActive = (href: string, current: string, also: string[] = []) => {
  if (href === "/admin") return current === href;
  if (also.some((path) => under(path, current))) return true;
  return under(href, current) && !ALL_HREFS.some((other) => other.startsWith(`${href}/`) && under(other, current));
};

// The pages used every day, in this order: the first four the business has go in the bar at the bottom
// on phones (as in an app), and are fetched ahead so they open at once. A business that has not
// switched anything on yet gets its website and Oversikt (the functions) there; on phones not the
// website, which is for a larger screen. Kurs after the bookings (simulering 2026-11-29: the yoga studio had no «Kurs» in the bar).
// The order is `primary` on each item (Hjem 1, Ordrer 2, Timebestilling 3, Kurs 4, Produkter 5, Kunder 6, Gavekort 7,
// Nettside 8, Oversikt 9, Statistikk 10).
const PRIMARY = groups
  .flatMap((group) => group.items.flatMap((item) => [item, ...(item.children ?? [])]))
  .filter((item) => item.primary)
  .sort((a, b) => a.primary! - b.primary!)
  .map((item) => item.href);

/** `phone`: the bar at the bottom, without the pages for a larger screen (simulering 2026-11-29: «Nettside» went straight to the wall) */
export function primaryItems(modules: TenantModules, selfServe: AdminMode = false, areas?: readonly Area[], phone = false) {
  const all = groups.flatMap((group) => group.items.flatMap((item) => [item, ...(item.children ?? [])]));
  return PRIMARY.map((href) => all.find((item) => item.href === href)!)
    .filter((item) => shows(item, modules, selfServe, areas) && !(phone && desktopOnly(item.href)))
    .slice(0, 4)
    .map((item) => (selfServe && item.selfServeLabel ? { ...item, label: item.selfServeLabel } : item));
}

/**
 * The pages fetched ahead when the browser is idle, so that a click in the menu shows the page at once:
 * the main pages first, then the rest of the menu. Not the settings pages themselves (some ask Stripe or
 * the carrier when they open; only the Innstillinger page with the cards), and never the journal or the
 * till (prefetch.ts).
 */
export function pagesAhead(modules: TenantModules, selfServe: AdminMode, areas?: readonly Area[]): string[] {
  const rest = visibleGroups(modules, selfServe, undefined, areas)
    .flatMap((group) => group.items.flatMap((item) => [item.href, ...(item.children ?? []).map((c) => c.href)]))
    .filter((href) => href.startsWith("/"));
  return [...new Set([...primaryItems(modules, selfServe, areas).map((item) => item.href), ...rest])];
}

interface NavProps {
  modules: TenantModules;
  /** The industry's word for what is on the price list: «Tjenester» for a salon (src/lib/tenant/words.ts) */
  servicesLabel?: string;
  /** A business that signed up itself: Nettside, Oversikt (the functions), Abonnement */
  selfServe?: AdminMode;
  /** The areas the person's role opens (roles.ts); missing = all */
  areas?: Area[];
  onNavigate?: () => void;
}

// Which drop-downs are open, kept in this browser (localStorage) so the menu looks the same on the next
// visit. Only a convenience: without storage (a private window) they open with the page that is chosen.
const OPEN_KEY = "tuli.admin.meny-apen";
const OPEN_EVENT = "tuli:meny-apen";

function readOpen(): string {
  try {
    return window.localStorage.getItem(OPEN_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

function parseOpen(raw: string): Record<string, boolean> {
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" ? (value as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeOpen(value: Record<string, boolean>) {
  try {
    window.localStorage.setItem(OPEN_KEY, JSON.stringify(value));
  } catch {}
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function subscribeOpen(changed: () => void) {
  window.addEventListener(OPEN_EVENT, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(OPEN_EVENT, changed);
    window.removeEventListener("storage", changed);
  };
}

/** One page in the menu: a whole pill in the panel, the start of the pill that runs into the sheet beside it */
function NavLink({
  item: { href, label, icon: Icon, also },
  current,
  pill,
  rail,
  slim,
  sub = false,
  room = false,
  holds = false,
  onNavigate,
}: {
  item: Item;
  current: string;
  /** The gliding pill is measured, so the item itself is not the pill */
  pill: boolean;
  rail: boolean;
  slim: boolean;
  /** A page in a drop-down: a step in, and a little smaller */
  sub?: boolean;
  /** Room on the right for the drop-down's arrow */
  room?: boolean;
  /** Its drop-down is closed and holds the chosen page, so it shows as chosen in its place */
  holds?: boolean;
  onNavigate?: () => void;
}) {
  const current_ = isActive(href, current, also);
  const active = current_ || holds;
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={current_ ? "page" : undefined}
      data-holds-current={holds || undefined}
      title={slim ? label : undefined}
      className={cn(
        "relative flex items-center gap-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2",
        slim ? "ml-2.5 h-10" : sub ? "h-9 pl-9 pr-4 text-[13px]" : "h-10 px-4",
        room && "pr-12",
        slim && (active ? "pl-[11.5px]" : "admin-glass w-10 justify-center"),
        active
          ? cn(
              "font-semibold text-foreground focus-visible:outline-primary",
              // Before the pill is measured (and on the server) the item is the pill itself
              !pill && cn("bg-background", rail && "admin-meny-valgt rounded-r-none")
            )
          : cn("text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white", rail && !slim && "mr-3")
      )}
    >
      <Icon className={cn("shrink-0 transition-colors duration-200", sub ? "h-[15px] w-[15px]" : "h-[17px] w-[17px]", active ? "text-primary" : "text-white/75")} aria-hidden />
      <span className={slim ? "sr-only" : undefined}>{label}</span>
    </Link>
  );
}

/**
 * The menu: one list per group, each group under a small heading, on dark green. In the menu beside
 * the page (`rail`) the chosen page is a paper pill that runs into the page (`.admin-meny-valgt`);
 * narrow, only the icons show, in round buttons, with lines between the groups and the names as
 * tooltips. In the panel on phones (`sheet`) the chosen page is a whole pill.
 *
 * The pill is one element that glides from the page that was open to the one that was clicked (Ryan
 * 2026-11-21). The chosen page is the one a click is on its way to (usePendingPath), so the menu answers
 * at once. It is scrolled into view when the menu is longer than the screen, and a shade at the bottom
 * shows that there is more below (the scrollbar is hidden: it would stand between the pill and the sheet).
 */
export default function AdminNav({
  modules,
  servicesLabel,
  areas,
  selfServe = false,
  onNavigate,
  variant = "sheet",
  narrow = false,
}: NavProps & { variant?: "rail" | "sheet"; narrow?: boolean }) {
  const pathname = usePathname();
  const current = usePendingPath() ?? pathname;
  const rail = variant === "rail";
  const slim = rail && narrow;
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  // Where the chosen page is, measured: null until then (and on the server), when the item itself is the pill
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  // No gliding the first time (the pill is already in place) or while the menu changes width
  const [glide, setGlide] = useState(false);
  // Drop-downs the user has opened or closed, remembered in this browser; otherwise one is open while
  // one of its pages is chosen
  const saved = useSyncExternalStore(subscribeOpen, readOpen, () => "{}");
  const toggled = useMemo(() => parseOpen(saved), [saved]);
  const setToggled = (next: (t: Record<string, boolean>) => Record<string, boolean>) => writeOpen(next(toggled));
  // One drop-down open at a time (Ryan 2026-11-27): opening one, or going to a page outside them, closes the rest
  const dropdowns = visibleGroups(modules, selfServe, servicesLabel, areas).flatMap((g) => g.items.filter((i) => (i.children ?? []).length > 0).map((i) => i.href));
  const only = (href: string | null) => writeOpen(Object.fromEntries(dropdowns.map((h) => [h, h === href])));
  const isOpen = (item: Item) => toggled[item.href] ?? (isActive(item.href, current, item.also) || (item.children ?? []).some((c) => isActive(c.href, current, c.also)));

  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    // Where an item is in the menu, scrolled or not (an item may sit inside a positioned box of its own)
    const topIn = (item: HTMLElement) => item.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    const measure = () => {
      // The chosen page, or the row of the closed drop-down it is hidden in
      const chosen = nav.querySelector<HTMLElement>('[aria-current="page"]');
      const item = chosen?.closest("[inert]") ? nav.querySelector<HTMLElement>("[data-holds-current]") : chosen;
      setPill(item && item.offsetParent ? { top: topIn(item), height: item.offsetHeight } : null);
      return item;
    };
    // To the middle when it is outside (or at the very edge of) what shows; left alone otherwise
    const reveal = (item: HTMLElement | null) => {
      if (!item) return;
      const top = topIn(item);
      const outside = top - 28 < nav.scrollTop || top + item.offsetHeight + 28 > nav.scrollTop + nav.clientHeight;
      if (outside) nav.scrollTop = top - (nav.clientHeight - item.offsetHeight) / 2;
    };
    // 24 px: the room under the last item does not count as more
    const check = () => setMore(nav.scrollHeight - nav.scrollTop - nav.clientHeight > 24);
    reveal(measure());
    check();
    nav.addEventListener("scroll", check, { passive: true });

    // Also when the window changes size (or the menu first shows, from phone width)
    const observer = new ResizeObserver(() => {
      reveal(measure());
      check();
    });
    observer.observe(nav);
    // A drop-down that opens or closes moves the pages under it, frame by frame: measure as it does
    const dropdowns = new ResizeObserver(() => {
      measure();
      check();
    });
    nav.querySelectorAll("[data-dropdown]").forEach((el) => dropdowns.observe(el));
    return () => {
      nav.removeEventListener("scroll", check);
      observer.disconnect();
      dropdowns.disconnect();
    };
    // Also when the menu itself changes: a function switched on or off moves the pages under it
  }, [current, slim, modules, selfServe, toggled]);

  // Glide only between pages: off while the menu changes width, on again after the first measured frame
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGlide(true));
    return () => {
      cancelAnimationFrame(frame);
      setGlide(false);
    };
  }, [slim]);

  return (
    <nav
      ref={ref}
      aria-label="Admin"
      className={cn(
        // Positioned, so the names hidden for screen readers (sr-only, absolute) stay inside and do not
        // make the window scroll. Rail: 18 px above the first item for the curve into the sheet.
        "relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        rail ? "pl-3 pt-[18px]" : "px-3"
      )}
    >
      {pill && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-0 bg-background motion-reduce:transition-none",
            glide && "transition-[transform,height] duration-300 ease-[cubic-bezier(0.3,0.7,0.2,1)]",
            rail ? "admin-meny-valgt right-0 rounded-l-full" : "right-3 rounded-full",
            slim ? "left-[22px]" : "left-3"
          )}
          style={{ transform: `translateY(${pill.top}px)`, height: pill.height }}
        />
      )}
      {visibleGroups(modules, selfServe, servicesLabel, areas).map((group, i) => (
        <div key={group.label ?? i} className={i > 0 ? (slim ? "mt-2.5" : "mt-4") : undefined}>
          {group.label &&
            (slim ? (
              <div className="mb-2.5 ml-[18px] mr-[30px] h-px bg-white/15" role="separator" aria-hidden />
            ) : (
              <p className="mb-1.5 px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">{group.label}</p>
            ))}
          <ul className={slim ? "space-y-1.5" : "space-y-1"}>
            {group.items.map((item) => {
              const children = item.children ?? [];
              const open = isOpen(item);
              const holds = !open && !slim && children.some((c) => isActive(c.href, current, c.also));
              return (
                <li key={item.href}>
                  {slim ? (
                    // Narrow: only the main pages, no drop-downs (Ryan 2026-11-28). A drop-down is one icon
                    // that goes to its own page (or its first page), and shows as chosen on all its pages.
                    <NavLink
                      item={{ ...item, href: item.section ? children[0].href : item.href, also: [...(item.also ?? []), ...children.flatMap((c) => [c.href, ...(c.also ?? [])])] }}
                      current={current}
                      pill={Boolean(pill)}
                      rail={rail}
                      slim
                      onNavigate={onNavigate}
                    />
                  ) : item.section ? (
                    // The section's own row: opens and closes it
                    <button
                        type="button"
                        onClick={() => (open ? setToggled((t) => ({ ...t, [item.href]: false })) : only(item.href))}
                        aria-expanded={open}
                        aria-controls={`undermeny-${item.href.replace(/\W/g, "")}`}
                        data-holds-current={holds || undefined}
                        className={cn(
                          "relative flex h-10 w-full items-center gap-2.5 rounded-full px-4 text-left text-sm font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2",
                          holds
                            ? cn("font-semibold text-foreground focus-visible:outline-primary", !pill && cn("bg-background", rail && "admin-meny-valgt rounded-r-none"))
                            : cn("text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white", rail && "mr-3 w-[calc(100%-0.75rem)]")
                        )}
                      >
                        <item.icon className={cn("h-[17px] w-[17px] shrink-0", holds ? "text-primary" : "text-white/75")} aria-hidden />
                        <span className="flex-1">{item.label}</span>
                        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200 motion-reduce:transition-none", holds ? "text-foreground/60" : "text-white/60", open && "rotate-180")} aria-hidden />
                      </button>
                  ) : (
                  <div className="relative">
                    <NavLink
                      item={item}
                      current={current}
                      pill={Boolean(pill)}
                      rail={rail}
                      slim={slim}
                      // A click on Nettside, Salg or Markedsføring opens its pages too (Ryan 2026-11-27)
                      onNavigate={() => {
                        if (!slim) only(children.length > 0 ? item.href : null);
                        onNavigate?.();
                      }}
                      room={children.length > 0 && !slim}
                      holds={holds}
                    />
                    {children.length > 0 && !slim && (
                      <button
                        type="button"
                        onClick={() => (open ? setToggled((t) => ({ ...t, [item.href]: false })) : only(item.href))}
                        aria-expanded={open}
                        aria-controls={`undermeny-${item.href.replace(/\W/g, "")}`}
                        aria-label={`${open ? "Skjul" : "Vis"} sidene under ${item.label}`}
                        className={cn(
                          "absolute top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2",
                          rail ? "right-5" : "right-2",
                          isActive(item.href, current) || holds ? "text-foreground/60 hover:bg-foreground/10 focus-visible:outline-primary" : "text-white/60 hover:bg-white/10 hover:text-white focus-visible:outline-white"
                        )}
                      >
                        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
                      </button>
                    )}
                  </div>
                  )}
                  {children.length > 0 &&
                    !slim && (
                      // Opens and closes with the height (grid rows from 0 to 1), and cannot be reached while closed
                      <div
                        data-dropdown
                        id={`undermeny-${item.href.replace(/\W/g, "")}`}
                        inert={!open}
                        className={cn(
                          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
                          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                        )}
                      >
                        <ul className="min-h-0 space-y-1 overflow-hidden pt-1">
                          {children.map((c) => (
                            <li key={c.href}>
                              <NavLink
                                item={c}
                                current={current}
                                pill={Boolean(pill)}
                                rail={rail}
                                slim={false}
                                onNavigate={() => {
                                  only(item.href);
                                  onNavigate?.();
                                }}
                                sub
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {/* Room for the curve under the last item, and the shade when there is more below */}
      <div className="h-[18px]" aria-hidden />
      {rail && more && (
        <div className="pointer-events-none sticky bottom-0 -mt-10 h-10 bg-gradient-to-t from-[#0c2218] to-transparent" aria-hidden />
      )}
    </nav>
  );
}

/** The pages under «Mer» on phones: the rest of the menu, without the tabs and the pages for a larger screen */
function moreItems(modules: TenantModules, selfServe: AdminMode, servicesLabel: string | undefined, tabs: Item[], areas?: readonly Area[]): Item[] {
  const all = visibleGroups(modules, selfServe, servicesLabel, areas).flatMap((g) => g.items.flatMap((item) => [item, ...(item.children ?? [])]));
  const seen = new Set(tabs.map((t) => t.href));
  return all.filter((item) => item.href.startsWith("/") && !desktopOnly(item.href) && !seen.has(item.href) && (seen.add(item.href), true));
}

/**
 * Phones and tablets: a floating pill of clear liquid glass at the bottom, as in iOS apps (Ryan
 * 2026-11-28), with the four pages used most and «Mer». Made with the coming iOS and Android apps in mind:
 * reachable with the thumb, and clear of the home indicator (safe-area-inset-bottom).
 *
 * The chosen page is a lens of glass under its tab. Press and slide the finger along the pill and the lens
 * follows it; let go, and the page under the finger opens. «Mer» (a tap, or holding it) makes the pill
 * grow upwards with the other pages; what is only for a larger screen is not there.
 */
export function MobileTabs({ inApp = false, ...nav }: NavProps & { inApp?: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const current = usePendingPath() ?? pathname;
  const tabs = primaryItems(nav.modules, nav.selfServe, nav.areas, true);
  const more = moreItems(nav.modules, nav.selfServe ?? false, nav.servicesLabel, tabs, nav.areas);
  const found = tabs.findIndex((tab) => isActive(tab.href, current, tab.also));
  // A page that is not in the bar belongs under «Mer»
  const index = open ? tabs.length : found === -1 ? tabs.length : found;
  const count = tabs.length + 1;
  const { barProps, lens, lensStyle } = usePillPress({ count, open, setOpen });

  // Escape closes «Mer»
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tab = "relative z-[1] flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors duration-200 select-none [-webkit-touch-callout:none]";

  return (
    <>
      {/* Behind the open «Mer»: a veil that closes it */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={cn("fixed inset-0 z-30 bg-[#0b1f17]/20 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
      />
      <nav aria-label="Hovedmeny" className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 px-3 print:hidden lg:hidden">
        <div data-apen={open || undefined} className="meny-pille pointer-events-auto relative mx-auto max-w-md rounded-[28px]">
          {/* «Mer»: the pill grows upwards with the other pages */}
          <div
            id="meny-mer"
            inert={!open}
            className={cn("grid transition-[grid-template-rows] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
          >
            <div className="min-h-0 overflow-hidden">
              <div className={cn("px-3 pb-1 pt-4 transition-[opacity,transform] duration-300", open ? "translate-y-0 opacity-100 delay-75" : "translate-y-3 opacity-0")}>
                <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
                  {more.map(({ href, label, icon: Icon }) => {
                    const here = isActive(href, current);
                    return (
                      <li key={href}>
                        <Link href={href} onPointerDown={() => haptic("lett")} onClick={() => setOpen(false)} aria-current={here ? "page" : undefined} className="flex flex-col items-center gap-1.5 rounded-2xl py-1 text-center">
                          <span className={cn("meny-ikon grid h-12 w-12 place-items-center rounded-2xl", here && "meny-ikon-valgt text-accent-foreground")}>
                            <Icon className="h-[22px] w-[22px]" aria-hidden />
                          </span>
                          <span className="w-full truncate px-0.5 text-[11px] font-medium text-foreground/80">{label}</span>
                        </Link>
                      </li>
                    );
                  })}
                  {/* In the Tuli app: back to its list of businesses (Ryan 2026-12-01) */}
                  {inApp && <AppSwitch onDone={() => setOpen(false)} />}
                </ul>
                <p className="mt-4 px-2 text-center text-[11px] leading-snug text-foreground/55">Nettsiden og oppsettet gjør du på en større skjerm.</p>
                <div className="mx-3 mt-3 h-px bg-foreground/[0.08]" aria-hidden />
              </div>
            </div>
          </div>

          <div className="relative flex h-14 touch-none px-1" {...barProps}>
            <span
              aria-hidden
              data-trykk={lens ? "" : undefined}
              className={cn(
                "meny-linse pointer-events-none absolute inset-y-1 left-1 rounded-full motion-reduce:transition-none",
                lens ? "transition-[transform,width] duration-150 ease-out" : "transition-[transform,width] duration-[450ms] ease-[cubic-bezier(0.34,1.4,0.5,1)]"
              )}
              style={lensStyle(index)}
            />
            {tabs.map(({ href, label, short, icon: Icon }, i) => (
              <Link key={href} href={href} data-fane draggable={false} onClick={() => setOpen(false)} aria-current={i === index && !open ? "page" : undefined} className={cn(tab, i === index ? "text-accent-foreground" : "text-foreground/65")}>
                <Icon className="h-5 w-5" aria-hidden />
                <span className="max-w-full truncate px-1">{short ?? label}</span>
              </Link>
            ))}
            <button
              type="button"
              data-fane
              onClick={(event) => {
                // From the keyboard; a finger is handled in end()
                if (event.detail === 0) setOpen((o) => !o);
              }}
              aria-expanded={open}
              aria-controls="meny-mer"
              className={cn(tab, index === tabs.length ? "text-accent-foreground" : "text-foreground/65")}
            >
              <Ellipsis className={cn("h-5 w-5 transition-transform duration-300", open && "rotate-90")} aria-hidden />
              <span>{open ? "Lukk" : "Mer"}</span>
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}
