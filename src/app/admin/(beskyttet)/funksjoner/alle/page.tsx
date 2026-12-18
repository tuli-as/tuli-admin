import { hasSelfServeAdmin, siteEditor } from "@/lib/tenant/admin-mode";
import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { hasOrCanAsk, ON_REQUEST_MODULES } from "@/lib/tenant/industry";
import { wordsFor } from "@/lib/tenant/words";
import { moduleRequestsOf } from "@/lib/tenant/self-serve";
import FunctionsBoard from "../FunctionsBoard";
import { readiness } from "../readiness-data";

export const metadata = { title: "Alle funksjoner" };
export const dynamic = "force-dynamic";

const day = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", timeZone: "Europe/Oslo" });

/**
 * Admin → Oversikt → Alle funksjoner (/admin/funksjoner/alle; Oversikt itself until 2026-11-29, «Funksjoner»
 * until 2026-11-28): what the business has switched on, and what it can add (FunctionsBoard.tsx). Oversikt
 * (../page.tsx) is the front page, with goals and the guides per industry.
 */
export default async function ModulesPage() {
  await requireAdminPage();
  const tenant = await getTenant();
  // Signed up itself, or set up by Tuli with the self-serve admin (admin-mode.ts)
  if (!hasSelfServeAdmin(tenant)) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl md:text-4xl">Oversikt</h1>
        <p className="mt-3 text-foreground/70">Funksjonene for {tenant.name} er satt opp av Tuli. Ta kontakt med Tuli for å endre dem.</p>
      </div>
    );
  }
  const [asked, ownKey] = await Promise.all([moduleRequestsOf(), tenantSecret("STRIPE_SECRET_KEY")]);
  // Who can ask for what is in the manifests (`offered`). A business that already has it on still sees it.
  const offered = ON_REQUEST_MODULES.filter((module) => hasOrCanAsk(module, tenant));
  const requests = offered.map((module) => {
    const open = asked.find((q) => q.module === module && q.status === "ny");
    return { module, on: Boolean(tenant.modules[module]), asked: open ? day.format(open.createdAt) : null };
  });
  const ready = await readiness(tenant, Boolean(tenant.settings.stripeConnect?.active || ownKey));
  return (
    <div className="mx-auto max-w-5xl">
      <FunctionsBoard initial={tenant.modules} initialHidden={tenant.settings.hiddenOnSite ?? []} requests={requests} ready={ready} builder={siteEditor(tenant) !== null} services={wordsFor(tenant.settings).Services} />
    </div>
  );
}

