import { NextResponse } from "next/server";
import { ADMIN_KIND_IDS } from "@/lib/push/kinds";
import { runPushJobs } from "@/lib/push/reports";
import { forEachTenant, isCronRequest } from "@/lib/tenant/jobs";

// Every hour, for each business: the push notifications that come at set times (src/lib/push/reports.ts),
// such as the evening report at 20 in Oslo. ?bare=<kind> runs one kind now, whatever the hour (a test
// with CRON_SECRET; only phones with Tuli's addresses get push until APP_PUSH_FOR_ALL=1).

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const only = params.get("bare") ?? undefined;
  if (only && !ADMIN_KIND_IDS.includes(only)) return NextResponse.json({ error: "Ukjent varsel" }, { status: 400 });
  const tenantId = params.get("bedrift");
  const now = new Date();
  const results = await forEachTenant((tenant) => runPushJobs(tenant, now, only), (tenant) => !tenantId || tenant.id === tenantId);
  console.info("[push] hourly jobs", { results });
  return NextResponse.json(results);
}
