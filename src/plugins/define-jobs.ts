import type { Tenant } from "@/lib/tenant/registry";
import type { PluginId } from "./registry";

// Jobbene en plugin kjører til faste tider (docs/plugins.md, fase 3), i src/plugins/<id>/jobs.ts. Bare på serveren.
// Hver jobb med egen tid har adressen /api/cron/plugin/<id>, og vercel.json lister den med tiden (Vercel trenger
// listen ved deploy; src/plugins/jobber.test.ts sjekker at den stemmer). Tidene er de samme som da hver funksjon
// hadde sin egen route (Ryan 2026-12-10: «Behold tidene nøyaktig»). Jobben kjøres i hver bedrift som har pluginen på.

export interface PluginJob {
  /** The last part of the address, /api/cron/plugin/<id> */
  id: string;
  /** When Vercel runs it (cron, UTC), exactly as in vercel.json */
  schedule: string;
  run: (tenant: Tenant) => Promise<unknown>;
  /** The line in the log after the run, with the results */
  log?: string;
}

export interface PluginJobs {
  id: PluginId;
  /** Jobs with a time of their own */
  jobs?: PluginJob[];
  /** Run in the core's daily job (/api/cron/daglig, 07:00 UTC), after the new customers are reported */
  daily?: (tenant: Tenant) => Promise<unknown>;
}

export const definePluginJobs = (jobs: PluginJobs) => jobs;
