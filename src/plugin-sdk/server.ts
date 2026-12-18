import "server-only";
import { isHealthBusiness } from "@/lib/api/scopes";
import { getSetting, setSetting } from "@/lib/settings";
import { getTenant, hasModule } from "@/lib/tenant/context";
import type { TenantModules } from "@/lib/tenant/types";
import type { WithId } from "@/plugins/access";
import type { PluginJobs } from "@/plugins/define-jobs";
import type { PluginServer } from "@/plugins/define-server";

// Det en plugin trenger på serveren uten å be om en tilgang: hvem bedriften er, hvem som er logget inn i admin,
// pluginens egne innstillinger, og det den melder inn til Oversikt, varslene og jobbene.

export const definePluginServer = (server: WithId<PluginServer>) => server as PluginServer;
export const definePluginJobs = (jobs: WithId<PluginJobs>) => jobs as PluginJobs;
export type { PluginServer } from "@/plugins/define-server";
export type { PluginJobs } from "@/plugins/define-jobs";
export type { Varsel } from "@/lib/varsler/types";
/** Øverst på hver side i admin: sender videre til innlogging, eller hjem når rollen ikke åpner siden */
export { requireAdminPage } from "@/lib/auth/admin";
/** Først i hver server action: stopper den som ikke er admin, eller som ikke har området til adressen */
export { requireAdmin } from "@/lib/auth/admin";
/** Hva kunden skal få vite når bedriften ikke er live eller nettsiden ikke er åpen; null når den tar imot kunder */
export { customerGate } from "@/lib/live/gate";
/** Om en funksjon er på hos bedriften, sjekket på nytt i handlinger fra nettsiden */
export const pluginIsOn = (id: string): Promise<boolean> => hasModule(id as keyof TenantModules);
/** Arbeid etter at svaret er sendt, for samme bedrift */
export { afterForTenant as afterResponse } from "@/lib/tenant/context";
/** Mellomlagring per bedrift, og å tømme den når noe er endret */
export { revalidateSitePath, tenantCache as cached, updateTenantTag as updateCached } from "@/lib/tenant/cache";

export interface Business {
  id: string;
  name: string;
  /** Nettadressen til bedriften, uten skråstrek til slutt */
  url: string;
  email: string;
  phone: string;
  /** Helsebedrift: kundens navn sammen med det hen har kjøpt eller bestilt, kan være en helseopplysning */
  health: boolean;
}

/** Bedriften siden eller handlingen gjelder */
export async function business(): Promise<Business> {
  const tenant = await getTenant();
  const s = tenant.settings;
  return { id: tenant.id, name: s.companyName || tenant.name, url: s.siteUrl.replace(/\/$/, ""), email: s.email, phone: s.phone, health: isHealthBusiness(tenant) };
}

/**
 * Pluginens egne innstillinger, i bedriftens database, under pluginens navn: to plugins kan ikke lese eller skrive
 * over hverandres. Små verdier, ikke nøkler: verdiene lagres som de er.
 */
export function pluginSettings(plugin: string) {
  const name = (key: string) => `plugin:${plugin}:${key}`;
  return {
    get: (key: string): Promise<string | null> => getSetting(name(key)),
    set: (key: string, value: string): Promise<void> => setSetting(name(key), value),
  };
}
