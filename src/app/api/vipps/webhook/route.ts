import { NextResponse } from "next/server";
import { getSetting } from "@/lib/settings";
import { verifyWebhook } from "@/lib/vipps";
import { syncVippsReference } from "@/lib/payments/vipps-orders";

// Vipps ePayment webhooks (authorized, aborted, expired, terminated). The event only says which
// payment changed; the order is then brought up to date from Vipps itself.

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = await getSetting("vipps_webhook_secret");
  const body = await request.text();
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (!secret || !verifyWebhook({ body, pathAndQuery: url.pathname + url.search, host, headers: request.headers, secret })) {
    console.error("[vipps-webhook] signature check failed");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let reference = "";
  try {
    reference = (JSON.parse(body) as { reference?: string }).reference ?? "";
  } catch {
    return NextResponse.json({ error: "Bad body" }, { status: 400 });
  }
  try {
    const result = await syncVippsReference(reference);
    return NextResponse.json({ received: true, result });
  } catch (error) {
    // 500 makes Vipps try again later
    console.error("[vipps-webhook] could not handle event", { reference, error: String(error) });
    return NextResponse.json({ error: "Could not handle event" }, { status: 500 });
  }
}
