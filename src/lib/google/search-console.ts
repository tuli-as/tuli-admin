import "server-only";
import { osloToday } from "@/lib/admin/vat-report";
import { GoogleApiError, googleGet, googlePost, isGoogleConfigured } from "./auth";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import type { Result } from "./analytics-data";
import { tenantCache } from "@/lib/tenant/cache";

// How the business shows up in Google search, from Search Console, for Admin → Statistikk. Search Console
// is a couple of days behind. Unlike Analytics it covers everyone, since it is Google's own
// count of searches, not something measured on the site.
//
// The property is found among those the service account has access to: the domain property
// (sc-domain:lindehud.no, which a business may have from before) or a URL prefix. GSC_SITE_URL can
// name it instead.

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";

export const isSearchConsoleConfigured = isGoogleConfigured;
async function site(): Promise<string> {
  const configured = await tenantSecret("GSC_SITE_URL");
  if (configured) return configured;
  // The business's own domain, as a domain property or a URL prefix
  const domain = new URL((await getTenant()).settings.siteUrl).host.replace(/^www\./, "");
  const PREFERRED = [`sc-domain:${domain}`, `https://${domain}/`, `https://www.${domain}/`];
  const { siteEntry = [] } = await googleGet<{ siteEntry?: { siteUrl: string }[] }>("https://www.googleapis.com/webmasters/v3/sites", SCOPE);
  const found = PREFERRED.find((url) => siteEntry.some((e) => e.siteUrl === url));
  if (!found) throw new GoogleApiError(`Tjenestekontoen har ikke tilgang til ${domain} i Search Console ennå. Legg den til som bruker (se under).`);
  return found;
}

export interface SearchRow {
  key: string;
  clicks: number;
  impressions: number;
  /** Clicks per impression, 0–1 */
  ctr: number;
  /** Average position in the results, 1 = top */
  position: number;
}

export interface SearchSummary {
  totals: Omit<SearchRow, "key">;
  queries: SearchRow[];
  pages: SearchRow[];
}

interface Response {
  rows?: { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number }[];
}

function dateDaysAgo(days: number): string {
  const d = new Date(`${osloToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function load(days: number): Promise<SearchSummary> {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(await site())}/searchAnalytics/query`;
  const range = { startDate: dateDaysAgo(days - 1), endDate: osloToday(), dataState: "all" };
  const query = (dimensions: string[], rowLimit: number) => googlePost<Response>(url, SCOPE, { ...range, dimensions, rowLimit });
  const [totals, queries, pages] = await Promise.all([query([], 1), query(["query"], 15), query(["page"], 10)]);
  const rows = (r: Response): SearchRow[] =>
    (r.rows ?? []).map((x) => ({ key: x.keys?.[0] ?? "", clicks: x.clicks, impressions: x.impressions, ctr: x.ctr, position: x.position }));
  const t = totals.rows?.[0];
  return {
    totals: { clicks: t?.clicks ?? 0, impressions: t?.impressions ?? 0, ctr: t?.ctr ?? 0, position: t?.position ?? 0 },
    queries: rows(queries),
    pages: rows(pages).map((r) => ({ ...r, key: r.key.replace(/^https?:\/\/[^/]+/, "") || "/" })),
  };
}

const cached = tenantCache(load, ["gsc-summary"], { revalidate: 3600 });

export async function searchSummary(days: number): Promise<Result<SearchSummary>> {
  try {
    return { ok: true, data: await cached(days) };
  } catch (error) {
    return { ok: false, error: error instanceof GoogleApiError ? error.message : "Kunne ikke hente fra Search Console." };
  }
}
