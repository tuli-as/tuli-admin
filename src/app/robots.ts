import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getTenant } from "@/lib/tenant/context";
import { normalizeHost } from "@/lib/tenant/registry";
import { isAppHost } from "@/lib/tenant/hosts";
import { appRobots } from "@/lib/docs/crawl";

// Per business: only its own public domain may be indexed. Test addresses (*.vercel.app,
// <id>.localhost) and any other host get "disallow everything".
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // app.tuli.no is the platform itself, not a business: its documentation (src/lib/docs/crawl.ts)
  const requested = normalizeHost((await headers()).get("host") ?? "");
  if (isAppHost(requested)) return appRobots(requested);

  const tenant = await getTenant();
  const siteHost = new URL(tenant.settings.siteUrl).host.replace(/^www\./, "");
  const host = requested.replace(/^www\./, "");
  if (host !== siteHost) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/konto", "/handlekurv", "/kasse", "/bekreftelse"],
      },
    ],
    sitemap: `${tenant.settings.siteUrl}/sitemap.xml`,
  };
}
