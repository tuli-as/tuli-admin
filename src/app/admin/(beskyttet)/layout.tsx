import { adminMode } from "@/lib/tenant/admin-mode";
import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "@/components/admin/Link";
import { cookies, headers } from "next/headers";
import { isAppUserAgent } from "@/lib/app/pass";
import { ExternalLink } from "lucide-react";
import { getAdminAccess, requireAdminPage } from "@/lib/auth/admin";
import { canOpen } from "@/lib/auth/roles";
import { signOut } from "../logg-inn/actions";
import AdminRail from "./AdminRail";
import ProfileMenu from "./ProfileMenu";
import Varsler from "@/components/admin/Varsler";
import { hentAdminVarsler, merkAdminVarslerLest } from "./varsler-actions";
import { MENU_COOKIE } from "./menu-cookie";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";
import { blobKey } from "@/lib/tenant/platform-keys";
import { SUBSCRIPTION } from "@/closed/subscription";
import type { Subscription } from "@/lib/live/define";
import { wordsFor } from "@/lib/tenant/words";
import { UploadPrefixProvider } from "@/components/admin/UploadPrefix";
import PixelFlower from "@/components/brand/PixelFlower";
import AdminSearch from "@/components/admin/AdminSearch";
import { searchPages, type SearchItem } from "@/lib/admin/search-index";
import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import { SELF_SERVE_MODULES } from "@/lib/tenant/industry";
import { namedFn } from "./funksjoner/functions-meta";
import { GUIDES } from "./funksjoner/guide-catalog";
import { searchData } from "./sok-actions";

// Reads the session cookie on every request
export const dynamic = "force-dynamic";

// The green frame continues under the status bar on phones, and the page may use the whole screen (the
// header and the bar at the bottom keep clear of the notch and the home indicator themselves)
export const viewport: Viewport = { themeColor: "#236347", viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  const { BRAND_NAME } = await siteConstants();
  return { title: { default: "Admin", template: `%s – ${BRAND_NAME} admin` }, robots: { index: false, follow: false } };
}

// The frame around every admin page, in Tuli's look (`.tuli`, `.admin-ramme`, src/app/globals.css),
// Ryan 2026-11-21: dark green, with a green header across the top (the business on the left, the public
// site and the profile on the right), the menu on the left and the page on a sheet of paper beside it.
// On wide screens the frame stands still and only the sheet scrolls; the menu can be made narrow
// (AdminRail), and the business stays whole in the header. On phones and tablets the business and the
// profile at the top and a bar with the main pages at the bottom, as in an app. The business's own colours are for its public pages only.

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  // Everything the frame needs, in parallel
  const [{ LOGO, BRAND_NAME }, tenant, cookieStore, blob, access, requestHeaders] = await Promise.all([siteConstants(), getTenant(), cookies(), blobKey(), getAdminAccess(), headers()]);
  // The Tuli app (docs/mobilapp.md) says so in its user agent
  const inApp = isAppUserAgent(requestHeaders.get("user-agent"));
  // The parts of the admin this person's role opens (Ryan 2026-11-29): the menu and the search show only those
  const areas = access?.areas;
  // The self-serve admin, also for a business set up by Tuli that has it (admin-mode.ts)
  const nav = { modules: tenant.modules, selfServe: adminMode(tenant), servicesLabel: wordsFor(tenant.settings).Services, areas };
  // The business's favicon where it has one: made for a small square, where a wide logo is too small to read
  // (a wide wordmark, Ryan 2026-11-27); else its logo
  const business = <BusinessMark logo={tenant.settings.brand?.icon || LOGO} name={BRAND_NAME} />;
  const poweredBy = <PoweredBy />;
  // What the search finds without the database: the pages this business has, and for a business that
  // switches its functions itself, the functions and the guides (Ryan 2026-11-29)
  const services = nav.servicesLabel;
  const searchItems: SearchItem[] = ([
    ...searchPages(tenant.modules),
    ...(hasSelfServeAdmin(tenant)
      ? [
          ...SELF_SERVE_MODULES.map((id) => {
            const f = namedFn(id, services);
            return { label: f.title, href: `/admin/funksjoner/alle#${id}`, group: "Funksjoner", hint: tenant.modules[id] ? "På" : "Av · slå på under Alle funksjoner", words: `${f.label} ${f.text}` };
          }),
          ...GUIDES.map((g) => ({ label: g.title, href: `/admin/funksjoner/guide/${g.slug}`, group: "Guider", hint: g.short, words: "guide hvordan" })),
        ]
      : []),
  ] as SearchItem[]).filter((item) => !areas || canOpen(item.href.split(/[?#]/)[0], areas));

  return (
    <div className="admin-ramme relative flex-1 lg:flex lg:h-screen lg:flex-none lg:flex-col lg:overflow-hidden print:block print:h-auto print:overflow-visible">
      <AdminRail
        narrow={cookieStore.get(MENU_COOKIE)?.value === "smal"}
        inApp={inApp}
        {...nav}
        business={business}
        mobileHeader={
          // Phones and tablets: the business and the profile (the menu is the bar at the bottom).
          // Clear of the notch and the status bar when the page fills the whole screen, as in an app.
          // It stays at the top when the page scrolls, with the frame's green behind it (Ryan 2026-11-30).
          <header className="admin-ramme ramme-hjorner sticky top-0 z-30 flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] text-white print:hidden lg:hidden">
            {/* In the Tuli app, back to its list of businesses is under «Mer» in the menu at the bottom
                (Ryan 2026-12-01: an arrow here looked like «back to the page before») */}
            <div className="flex min-w-0 items-center gap-1">{business}</div>
            <div className="flex shrink-0 items-center gap-2">
              <AdminSearch items={searchItems} search={searchData} compact />
              <Varsler hent={hentAdminVarsler} merkLest={merkAdminVarslerLest} compact />
              <ProfileMenu name={admin.name} email={admin.email} signOut={signOut} tone="dark" compact inApp={inApp} />
            </div>
          </header>
        }
        // The search across the admin and the business's data, ⌘K, in the middle (Ryan 2026-11-29)
        headerCenter={<AdminSearch items={searchItems} search={searchData} />}
        headerEnd={
          <>
            {/* «Se live» with a live dot (Ryan 2026-11-24): the website as visitors see it. Before it is
                published, visitors get «Kommer snart», so the owner gets the preview, and it says so. */}
            <a
              href={tenant.sitePublished ? "/" : "/api/forhandsvisning"}
              target="_blank"
              rel="noopener"
              title={tenant.sitePublished ? "Nettsiden slik besøkende ser den nå" : "Nettsiden er ikke publisert ennå: besøkende ser «Kommer snart»"}
              className="admin-glass inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {tenant.sitePublished ? (
                <>
                  <span className="relative flex h-2 w-2" aria-hidden>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ADE80] opacity-75 motion-reduce:hidden" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#4ADE80]" />
                  </span>
                  Se live
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-white/50" aria-hidden />
                  {/* On one line (2026-11-29: it broke in two beside the centred search); short where the header is narrow */}
                  <span className="hidden 2xl:inline">Se forhåndsvisning</span>
                  <span className="2xl:hidden">Forhåndsvis</span>
                </>
              )}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
            {/* New orders, bookings, gift cards and customers, and news from Tuli (Ryan 2026-11-27) */}
            <Varsler hent={hentAdminVarsler} merkLest={merkAdminVarslerLest} />
            <ProfileMenu name={admin.name} email={admin.email} signOut={signOut} tone="dark" />
          </>
        }
        menuEnd={poweredBy}
      >
        <main className="admin-ark relative min-w-0 flex-1 px-4 pt-6 pb-[calc(var(--admin-faner)+1.5rem)] md:px-8 md:pt-10 md:pb-[calc(var(--admin-faner)+2.5rem)] lg:min-h-0 lg:overflow-y-auto print:overflow-visible">
          <SubscriptionNotice tenant={tenant} />
          <UploadPrefixProvider prefix={blob?.prefix ?? ""}>{children}</UploadPrefixProvider>
        </main>
      </AdminRail>
    </div>
  );
}

/** The business's logo (or its first letter) and name, linking to the overview */
function BusinessMark({ logo, name }: { logo: string; name: string }) {
  return (
    <Link
      href="/admin"
      className="flex min-w-0 items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      aria-label={`${name}, oversikt`}
    >
      {logo ? (
        // The business's own logo, any shape and colour: shown whole on paper, so dark logos show too.
        // Made small by Next when it can be (a logo is often a large file); SVG and unknown hosts as they are.
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#fffefa]">
          {canOptimize(logo) ? (
            <Image src={logo} alt="" width={28} height={28} className="h-7 w-7 object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-7 w-7 object-contain" />
          )}
        </span>
      ) : (
        <span className="admin-glass grid h-11 w-11 shrink-0 place-items-center rounded-full font-[family-name:var(--font-alice)] text-[22px] leading-none text-white" aria-hidden>
          {name.trim().charAt(0).toUpperCase() || "T"}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold leading-tight text-white">{name}</span>
        <span className="block text-xs text-white/60">Administrasjon</span>
      </span>
    </Link>
  );
}

/** The bottom of the wide menu (the public site and the profile are in the header) */
function PoweredBy() {
  return (
    <p className="flex items-center gap-1.5 px-7 text-xs text-white/55">
      Drevet av
      <a href="https://tuli.no" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-[family-name:var(--font-alice)] text-sm tracking-tight text-white/90 hover:underline">
        <PixelFlower size={17} />
        tuli.
      </a>
    </p>
  );
}

/**
 * The subscription on every admin page, only when something is wrong (src/lib/live/define.ts): a
 * charge that failed, or a subscription that has ended. Never while the business is only building.
 */
function SubscriptionNotice({ tenant }: { tenant: Parameters<Subscription["notice"]>[0] }) {
  const notice = SUBSCRIPTION?.notice(tenant);
  if (!notice) return null;
  return (
    <p className={`mx-auto mb-6 max-w-5xl rounded-xl border px-4 py-3 text-sm ${notice.tone === "danger" ? "border-danger-line bg-danger-soft text-danger" : "border-warn-line bg-warn-soft text-warn"}`}>
      {notice.text}{" "}
      <Link href={notice.link.href} className="font-medium underline">
        {notice.link.label}
      </Link>
    </p>
  );
}

/** Images Next can resize: the project's own files and the hosts in next.config.ts (never SVG) */
function canOptimize(src: string): boolean {
  if (/\.svg(\?|$)/i.test(src)) return false;
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  try {
    const { hostname, protocol } = new URL(src);
    return protocol === "https:" && (hostname === "cdn.shopify.com" || hostname.endsWith(".public.blob.vercel-storage.com"));
  } catch {
    return false;
  }
}
