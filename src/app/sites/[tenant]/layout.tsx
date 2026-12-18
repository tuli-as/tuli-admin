import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import "../../globals.css";
import "@/components/sites/rolig/rolig.css";
import { fontVariables } from "../../fonts";
import { getSite, getTenant } from "@/lib/tenant/context";
import { iconsFor } from "@/lib/tenant/icons";
import { listPrebuiltTenants } from "@/lib/tenant/prebuild";
import { getTenantById } from "@/lib/tenant/registry";
import ComingSoon from "@/components/sites/standard/ComingSoon";
import PreviewBar from "@/components/sites/standard/PreviewBar";
import PreviewBridge from "@/components/sites/standard/PreviewBridge";
import { isSitePreview } from "@/lib/tenant/preview";
import { hasUnpublishedDraft, siteForRender } from "@/lib/tenant/render";
import { surfaceLook } from "@/lib/tenant/site-design";
import { brandStyle } from "@/lib/tenant/brand-style";
import { roligStyle } from "@/lib/tenant/rolig";
import { siteStatus } from "@/lib/tenant/site-status";
import { closedToVisitor } from "@/lib/tenant/visitors";

// Root layout for the public pages. The proxy rewrites lindehud.no/produkter to
// /sites/linde/produkter, so [tenant] is the business, known from the address even when a page is
// built ahead of time (next/root-params, src/lib/tenant/context.ts). Every business in the register
// without a folder of its own uses these pages: the standard template with the business's colour. Until the site is published, visitors see «Kommer snart».
// Not showing `children` here does not keep them from the visitor: Next sends them along in the page data. So
// the pages themselves make nothing while the website is closed (src/lib/tenant/visitors.ts).
// The admin (src/app/admin/layout.tsx) has its own root layout.

/** A business in the register */
const hasSite = async (id: string) => Boolean(await getTenantById(id));

/** The businesses whose pages are built ahead of time (src/lib/tenant/prebuild.ts). May be none */
export async function generateStaticParams() {
  return (await listPrebuiltTenants()).map((tenant) => ({ tenant }));
}
// Not `dynamicParams = false` here: the pages below inherit it, and then a product added after the
// build (a slug not in generateStaticParams) would be 404 until the next deploy. Checked in the layout.

// Browser UI (e.g. Safari's status bar on iPhone) in the business's colour
export async function generateViewport({ params }: { params: Promise<{ tenant: string }> }): Promise<Viewport> {
  if (!(await hasSite((await params).tenant))) return {};
  const settings = await getSite();
  return settings.brand?.themeColor ? { themeColor: settings.brand.themeColor } : {};
}

// Titles and descriptions from the business's settings. No canonical here: it would be inherited
// by every page. Each page sets its own.
export async function generateMetadata({ params }: { params: Promise<{ tenant: string }> }): Promise<Metadata> {
  if (!(await hasSite((await params).tenant))) return {};
  const [tenant, settings] = await Promise.all([getTenant(), getSite()]);
  // Closed to visitors: only the name, as «Kommer snart» shows, not the texts the owner has written for Google
  if (await closedToVisitor()) {
    return {
      metadataBase: new URL(settings.siteUrl),
      title: tenant.name,
      robots: { index: false, follow: false },
      ...iconsFor(settings),
      ...(settings.analytics?.googleSiteVerification ? { verification: { google: settings.analytics.googleSiteVerification } } : {}),
    };
  }
  const seo = settings.seo;
  const title = seo?.title ?? tenant.name;
  const share = seo?.shareDescription ?? seo?.description;
  return {
    metadataBase: new URL(settings.siteUrl),
    title: { default: title, template: seo?.titleTemplate ?? `%s | ${tenant.name}` },
    description: seo?.description,
    openGraph: { type: "website", locale: "nb_NO", url: settings.siteUrl, siteName: tenant.name, title, description: share },
    twitter: { card: "summary_large_image", title, description: seo?.shortDescription ?? share },
    // Not in search engines before the site is published, or while it is closed for want of payment
    robots: siteStatus(tenant) === "apen" ? { index: true, follow: true } : { index: false, follow: false },
    ...iconsFor(settings),
    // Google Search Console: the code from the "HTML tag" verification method
    ...(settings.analytics?.googleSiteVerification ? { verification: { google: settings.analytics.googleSiteVerification } } : {}),
  };
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}>) {
  // The proxy only rewrites to businesses with public pages, but /sites/<anything> must not render
  if (!(await hasSite((await params).tenant))) notFound();
  const [tenant, settings] = await Promise.all([getTenant(), getSite()]);
  // An admin who has opened the preview sees the pages before they are published, and with the draft
  // from the editor (colour and look here; the rest in src/lib/tenant/render.ts)
  const inPreview = await isSitePreview();
  const preview = !tenant.sitePublished && inPreview;
  // Published, but no longer live (the subscription ended, src/lib/live): closed until it pays again
  const closed = siteStatus(tenant) === "stengt";
  const look = inPreview ? (await siteForRender()).settings : settings;
  return (
    <html lang="nb" suppressHydrationWarning>
      <body
        className={`${fontVariables} font-sans antialiased min-h-screen flex flex-col`}
        style={
          {
            ...brandStyle(look.brand?.themeColor),
            ...roligStyle(look),
            ...(surfaceLook(look.design?.page, look.brand?.themeColor)?.style as React.CSSProperties | undefined),
            // The small texts over the headings in the owner's colour (Ryan 2026-11-26)
            ...(look.design?.accent ? { "--aksent": look.design.accent } : {}),
          } as React.CSSProperties
        }
        // The owner's look for buttons, cards and headings (globals.css)
        // «Rolig» changes the sections (rolig.css); «Luftig» has its own layout (sites/luftig)
        data-oppsett={look.design?.layout === "rolig" ? "rolig" : undefined}
        data-knapper={look.design?.buttons}
        data-kort={look.design?.cards}
        data-skrift={look.design?.font}
        data-knappetekst={look.design?.buttonText}
        data-brodtekst={look.design?.text}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          forcedTheme="light"
          disableTransitionOnChange
        >
          {closed ? <ComingSoon closed /> : tenant.sitePublished || preview ? children : <ComingSoon />}
          {(preview || (inPreview && (await hasUnpublishedDraft(tenant.id)))) && <PreviewBar published={tenant.sitePublished} hidden={(tenant.settings.hiddenOnSite ?? []).filter((m) => tenant.modules[m as keyof typeof tenant.modules])} />}
          {inPreview && <PreviewBridge />}
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
