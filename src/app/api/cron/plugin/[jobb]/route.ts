import { NextResponse } from "next/server";
import { PLUGIN_JOBS } from "@/plugins/jobs";
import { forEachTenant, isCronRequest } from "@/lib/tenant/jobs";

// The plugins' jobs with a time of their own (src/plugins/<id>/jobs.ts): /api/cron/plugin/<id>, at the time in
// vercel.json, for each business that has the plugin on. Booking at five past every hour, courses at 25 past,
// and the shop's Vipps check at 06:30 UTC.

export const dynamic = "force-dynamic";
// The longest a job may take (the courses needed 120 seconds, the push jobs 300)
export const maxDuration = 300;

export async function GET(request: Request, { params }: { params: Promise<{ jobb: string }> }) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { jobb } = await params;
  const job = PLUGIN_JOBS.find((j) => j.id === jobb);
  if (!job) return NextResponse.json({ error: "Ukjent jobb" }, { status: 404 });
  const results = await forEachTenant((tenant) => job.run(tenant), (tenant) => Boolean(tenant.modules[job.plugin]));
  if (job.log) console.info(job.log, results);
  return NextResponse.json(results);
}
