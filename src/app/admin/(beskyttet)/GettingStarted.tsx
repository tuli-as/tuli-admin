import StartCard from "./StartCard";
import { getTenant } from "@/lib/tenant/context";
import { pluginStartSteps } from "@/plugins/server";
import { startSteps } from "./getting-started";

// «Kom i gang» on Hjem for a business that signed up itself: what is left before the site and the shop
// can be used. Each step is ticked off from the business's own data (Ryan 2026-11-21); the plugins that
// are on add their own (`start` in src/plugins/<id>/server.ts), and StartCard.tsx shows them. Gone when done.

export default async function GettingStarted() {
  const tenant = await getTenant();
  if (tenant.createdVia !== "registrering") return null;
  const steps = startSteps(tenant, await pluginStartSteps(tenant.modules, tenant.settings));
  if (steps.every((x) => x.done)) return null;
  return <StartCard steps={steps} />;
}
