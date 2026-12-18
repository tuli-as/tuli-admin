import "server-only";
import { GoogleApiError, googlePost, isGoogleConfigured } from "./auth";
import { tenantSecret } from "@/lib/tenant/context";
import { tenantCache } from "@/lib/tenant/cache";

// Visits from Google Analytics 4 (Data API), for Admin → Statistikk. Only visitors who said yes
// to statistics cookies are in it, so the numbers are lower than the real traffic.
//
// Environment: GA_PROPERTY_ID = the property's number (Administrator → Områdeinnstillinger),
// not the G-… measurement id.

const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

/** The business's Analytics property number, or null */
const propertyId = async () => (await tenantSecret("GA_PROPERTY_ID"))?.replace(/^properties\//, "") || null;

export const isAnalyticsDataConfigured = async () => (await (await isGoogleConfigured())) && Boolean(await propertyId());

export interface NamedCount {
  name: string;
  value: number;
  /** A second number where it helps, e.g. page views next to visitors */
  extra?: number;
}

export interface AnalyticsSummary {
  visitors: number;
  newVisitors: number;
  sessions: number;
  pageViews: number;
  /** Share of sessions that were engaged (stayed 10 s+, saw 2+ pages or bought), 0–1 */
  engagementRate: number;
  purchases: number;
  revenue: number;
  channels: NamedCount[];
  sources: NamedCount[];
  pages: NamedCount[];
  devices: NamedCount[];
  cities: NamedCount[];
  /** Visitors per day, oldest first */
  daily: { date: string; visitors: number }[];
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

interface Report {
  rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
}

const CHANNELS: Record<string, string> = {
  Direct: "Direkte",
  "Organic Search": "Google-søk og andre søkemotorer",
  "Paid Search": "Betalt søk",
  "Organic Social": "Sosiale medier",
  "Paid Social": "Betalt i sosiale medier",
  Referral: "Lenker fra andre nettsider",
  Email: "E-post",
  "Organic Shopping": "Shopping",
  "Organic Video": "Video",
  Display: "Bannerannonser",
  Unassigned: "Ukjent",
};

const DEVICES: Record<string, string> = { mobile: "Mobil", desktop: "PC", tablet: "Nettbrett", "smart tv": "TV" };

const named = (report: Report, label: (s: string) => string = (s) => s): NamedCount[] =>
  (report.rows ?? []).map((r) => ({
    name: label(r.dimensionValues?.[0]?.value ?? ""),
    value: Number(r.metricValues?.[0]?.value ?? 0),
    extra: r.metricValues?.[1] ? Number(r.metricValues[1].value) : undefined,
  }));

/** Social apps report themselves under several names (ig, l.instagram.com, m.facebook.com …) */
const SOURCES: [RegExp, string][] = [
  [/^\(direct\)$/, "Direkte (skrev adressen eller bokmerke)"],
  [/^\(not set\)$/, "Ukjent"],
  [/(^|\.)(ig|instagram)(\.com)?$/i, "Instagram"],
  [/(^|\.)(fb|facebook)(\.com)?$/i, "Facebook"],
  [/(^|\.)tiktok(\.com)?$/i, "TikTok"],
  [/(^|\.)snapchat(\.com)?$/i, "Snapchat"],
  [/(^|\.)pinterest\./i, "Pinterest"],
  [/^google$/i, "Google"],
  [/^bing$/i, "Bing"],
  [/^duckduckgo$/i, "DuckDuckGo"],
];
const sourceName = (s: string) => SOURCES.find(([re]) => re.test(s))?.[1] ?? s;

/** Adds up rows that ended up with the same name */
function merge(items: NamedCount[], limit: number): NamedCount[] {
  const byName = new Map<string, NamedCount>();
  for (const i of items) {
    const m = byName.get(i.name);
    if (m) {
      m.value += i.value;
      if (i.extra !== undefined) m.extra = (m.extra ?? 0) + i.extra;
    } else byName.set(i.name, { ...i });
  }
  return [...byName.values()].sort((a, b) => b.value - a.value).slice(0, limit);
}

/** GA gives Norwegian places in English: "Oslo Municipality" */
const cityName = (s: string) => (s === "(not set)" ? "Ukjent" : s.replace(/ Municipality$/, ""));

const PAGES: Record<string, string> = { "/": "Forsiden", "/produkter": "Nettbutikken", "/behandlinger": "Behandlinger", "/handlekurv": "Handlekurven" };

/** Every day in the period, also those without visitors (GA leaves them out) */
function allDays(days: number, rows: { date: string; visitors: number }[]) {
  const byDate = new Map(rows.map((r) => [r.date, r.visitors]));
  const today = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(new Date())}T12:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - (days - 1 - i));
    const date = d.toISOString().slice(0, 10);
    return { date, visitors: byDate.get(date) ?? 0 };
  });
}

async function load(days: number): Promise<AnalyticsSummary> {
  const property = await propertyId();
  if (!property) throw new GoogleApiError("GA_PROPERTY_ID mangler.");
  const dateRanges = [{ startDate: `${days - 1}daysAgo`, endDate: "today" }];
  const top = (dimension: string, metrics: string[], limit: number) => ({
    dateRanges,
    dimensions: [{ name: dimension }],
    metrics: metrics.map((name) => ({ name })),
    orderBys: [{ metric: { metricName: metrics[0] }, desc: true }],
    limit,
  });
  const url = (method: string) => `https://analyticsdata.googleapis.com/v1beta/properties/${property}:${method}`;
  // The API takes at most 5 reports per batch
  const [first, second] = await Promise.all([
    googlePost<{ reports: Report[] }>(url("batchRunReports"), SCOPE, {
      requests: [
        {
          dateRanges,
          metrics: ["activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate", "ecommercePurchases", "purchaseRevenue"].map((name) => ({ name })),
        },
        top("sessionDefaultChannelGroup", ["sessions"], 8),
        top("sessionSource", ["sessions"], 25),
        top("pagePath", ["screenPageViews", "activeUsers"], 10),
        top("deviceCategory", ["activeUsers"], 4),
      ],
    }),
    googlePost<{ reports: Report[] }>(url("batchRunReports"), SCOPE, {
      requests: [
        top("city", ["activeUsers"], 15),
        { dateRanges, dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }], orderBys: [{ dimension: { dimensionName: "date" } }], limit: 400 },
      ],
    }),
  ]);
  const [totals, channels, sources, pages, devices] = first.reports;
  const [cities, daily] = second.reports;
  const t = (i: number) => Number(totals.rows?.[0]?.metricValues?.[i]?.value ?? 0);
  return {
    visitors: t(0),
    newVisitors: t(1),
    sessions: t(2),
    pageViews: t(3),
    engagementRate: t(4),
    purchases: t(5),
    revenue: t(6),
    channels: named(channels, (s) => CHANNELS[s] ?? s),
    sources: merge(named(sources, sourceName), 8),
    pages: named(pages, (s) => PAGES[s] ?? s),
    devices: named(devices, (s) => DEVICES[s] ?? s),
    cities: merge(named(cities, cityName), 8),
    daily: allDays(
      days,
      (daily.rows ?? []).map((r) => {
        const d = r.dimensionValues?.[0]?.value ?? "";
        return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, visitors: Number(r.metricValues?.[0]?.value ?? 0) };
      })
    ),
  };
}

// Google's numbers change slowly and the API has quotas: fetch at most once an hour per period
const cached = tenantCache(load, ["ga-summary"], { revalidate: 3600 });

export async function analyticsSummary(days: number): Promise<Result<AnalyticsSummary>> {
  try {
    return { ok: true, data: await cached(days) };
  } catch (error) {
    return { ok: false, error: error instanceof GoogleApiError ? error.message : "Kunne ikke hente fra Google Analytics." };
  }
}

const cachedRealtime = tenantCache(
  async () => {
    const property = await propertyId();
  if (!property) throw new GoogleApiError("GA_PROPERTY_ID mangler.");
    const report = await googlePost<Report>(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runRealtimeReport`, SCOPE, {
      metrics: [{ name: "activeUsers" }],
    });
    return Number(report.rows?.[0]?.metricValues?.[0]?.value ?? 0);
  },
  ["ga-realtime"],
  { revalidate: 60 }
);

/** Visitors on the site the last 30 minutes (with consent), or null if it could not be fetched */
export async function visitorsNow(): Promise<number | null> {
  try {
    return await cachedRealtime();
  } catch {
    return null;
  }
}
