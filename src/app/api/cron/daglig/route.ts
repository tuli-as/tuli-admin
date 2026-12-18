import { NextResponse } from "next/server";
import { notifyNewSignups } from "@/lib/email/notify";
import { dailyJobsFor } from "@/plugins/jobs";
import { forEachTenant, isCronRequest } from "@/lib/tenant/jobs";

// Daily job at 07:00 UTC (vercel.json → crons; until 2026-12-10 /api/cron/nyhetsbrev), for each business: reports
// new customer accounts the sign-up pages missed, then the daily jobs of the plugins it has on (`daily` in
// src/plugins/<id>/jobs.ts: the customer club's bonus expiry, the next batch of newsletters). Vercel calls it with
// "Authorization: Bearer <CRON_SECRET>".

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const results = await forEachTenant(async (tenant) => {
    await notifyNewSignups().catch((error) => console.error("[signup] notice failed", { tenant: tenant.id, error: String(error) }));
    const done: Record<string, unknown> = {};
    for (const job of dailyJobsFor(tenant)) done[job.plugin] = await job.run(tenant);
    return done;
  });
  console.info("[daily] jobs", results);
  return NextResponse.json(results);
}
