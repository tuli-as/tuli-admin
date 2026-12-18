import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { osloToday } from "@/lib/admin/vat-report";

// Counts a page view for the anonymous visit statistics (see visitStats in the schema). Nothing
// about the visitor is stored: no cookies, no IP address. Only the page, which site the visit came
// from (the browser's referrer, reduced to a name like "Google"), whether it is a phone or a PC, and
// the country and city Vercel estimates from the IP address (which is not stored).

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor|vercel/i;

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "X"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)snapchat\.com$/, "Snapchat"],
  [/(^|\.)pinterest\./, "Pinterest"],
  [/(^|\.)(mail\.google\.com|outlook\.|mail\.)/, "E-post"],
];

function sourceName(referrer: string): string {
  if (!referrer) return "Direkte";
  let host = "";
  try {
    host = new URL(referrer).hostname.replace(/^www\./, "");
  } catch {
    return "Direkte";
  }
  return SOURCES.find(([re]) => re.test(host))?.[1] ?? host.slice(0, 80);
}

// Vercel's city header is URL-encoded ("S%C3%A3o%20Paulo"). Letters, spaces, dots, apostrophes and hyphens only.
function cityName(header: string | null): string | null {
  if (!header) return null;
  let city: string;
  try {
    city = decodeURIComponent(header).trim();
  } catch {
    return null;
  }
  return /^[\p{L} .'-]{1,60}$/u.test(city) ? city : null;
}

function deviceName(userAgent: string): string {
  if (/iPad|Tablet/i.test(userAgent)) return "Nettbrett";
  if (/Mobi|Android|iPhone/i.test(userAgent)) return "Mobil";
  return "PC";
}

export async function POST(request: Request) {
  const ignored = new Response(null, { status: 204 });
  const userAgent = request.headers.get("user-agent") ?? "";
  if (BOTS.test(userAgent)) return ignored;
  // Only from our own pages
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return ignored;

  let body: { path?: unknown; entry?: unknown; referrer?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return ignored;
  }
  const path = typeof body.path === "string" ? body.path.split("?")[0].slice(0, 120) : "";
  if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) return ignored;
  const entry = body.entry === true;

  const countryHeader = request.headers.get("x-vercel-ip-country");
  const country = countryHeader && /^[A-Z]{2}$/.test(countryHeader) ? countryHeader : null;
  const city = cityName(request.headers.get("x-vercel-ip-city"));

  const t = schema.visitStats;
  const day = osloToday();
  const count = (kind: "page" | "source" | "device" | "country" | "city", key: string, views: number, visits: number) =>
    getDb()
      .insert(t)
      .values({ day, kind, key, views, visits })
      .onConflictDoUpdate({ target: [t.day, t.kind, t.key], set: { views: sql`${t.views} + ${views}`, visits: sql`${t.visits} + ${visits}` } });
  try {
    await Promise.all([
      count("page", path, 1, entry ? 1 : 0),
      ...(entry
        ? [
            count("source", sourceName(typeof body.referrer === "string" ? body.referrer : ""), 0, 1),
            count("device", deviceName(userAgent), 0, 1),
            // Country as ISO code ("NO"), city as "Oslo|NO". Shown in Tuli admin → Kundestatistikk.
            ...(country ? [count("country", country, 0, 1)] : []),
            ...(country && city ? [count("city", `${city}|${country}`, 0, 1)] : []),
          ]
        : []),
    ]);
  } catch (error) {
    console.error("[besok] could not count", { error: String(error) });
  }
  return ignored;
}
