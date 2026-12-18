import "server-only";
import type { Tenant } from "@/lib/tenant/registry";
import type { PluginJob, PluginJobs } from "./define-jobs";
import type { PluginId } from "./registry";
import shop from "./shop/jobs";
import club from "./club/jobs";
import newsletter from "./newsletter/jobs";
import booking from "./booking/jobs";
import courses from "./courses/jobs";

// Jobbene til pluginene (src/plugins/<id>/jobs.ts, docs/plugins.md fase 3), i rekkefølgen i registeret.

export type { PluginJob, PluginJobs } from "./define-jobs";

const JOBS: PluginJobs[] = [shop, club, newsletter, booking, courses];

/** Jobbene med egen tid, og pluginen de hører til */
export const PLUGIN_JOBS: (PluginJob & { plugin: PluginId })[] = JOBS.flatMap((j) => (j.jobs ?? []).map((job) => ({ ...job, plugin: j.id })));

const ids = PLUGIN_JOBS.map((j) => j.id);
const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
if (twice.length) throw new Error(`To jobber har samme adresse: ${twice.join(", ")}`);

/** De daglige jobbene til pluginene som er på hos bedriften, i rekkefølgen i registeret */
export const dailyJobsFor = (tenant: Tenant) =>
  JOBS.flatMap((j) => (j.daily && tenant.modules[j.id] ? [{ plugin: j.id, run: j.daily }] : []));
