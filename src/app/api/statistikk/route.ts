import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { osloToday } from "@/lib/admin/vat-report";

// Counts a product view or add-to-cart for the anonymous product statistics (see productStats in
// the schema). Nothing about the visitor is read or stored: no cookies, no IP address.

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor/i;

export async function POST(request: Request) {
  const ignored = new Response(null, { status: 204 });
  if (BOTS.test(request.headers.get("user-agent") ?? "")) return ignored;
  // Only from our own pages
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return ignored;

  let body: { type?: unknown; productId?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return ignored;
  }
  const productId = Number(body.productId);
  if (!Number.isInteger(productId) || productId <= 0 || (body.type !== "view" && body.type !== "cart")) return ignored;

  const t = schema.productStats;
  const view = body.type === "view" ? 1 : 0;
  try {
    await getDb()
      .insert(t)
      .values({ day: osloToday(), productId, views: view, addsToCart: 1 - view })
      .onConflictDoUpdate({
        target: [t.day, t.productId],
        set: { views: sql`${t.views} + ${view}`, addsToCart: sql`${t.addsToCart} + ${1 - view}` },
      });
  } catch {
    // Unknown product (the foreign key refuses it): nothing to count
  }
  return ignored;
}
