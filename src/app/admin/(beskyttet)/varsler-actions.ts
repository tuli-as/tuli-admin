"use server";

import { getAdminAccess, requireAdmin } from "@/lib/auth/admin";
import { canOpen } from "@/lib/auth/roles";
import { getTenant } from "@/lib/tenant/context";
import { adminVarsler, markAdminVarselRead, markAllAdminVarslerRead } from "@/lib/varsler/admin";
import type { VarselListe } from "@/lib/varsler/types";

// The bell in the admin's header (src/components/admin/Varsler.tsx) fetches with these: on load, every
// minute while the tab is open, and when the list is opened. Each admin has their own «read».

export async function hentAdminVarsler(): Promise<VarselListe> {
  const admin = await requireAdmin();
  const [tenant, access] = await Promise.all([getTenant(), getAdminAccess()]);
  // Only what the person's role opens: an employee with a narrow role does not see customers or orders it cannot open
  return adminVarsler(admin.email, tenant.modules, (href) => !access || canOpen(href, access.areas));
}

/** One notification clicked; without an id, «Merk alle som lest» */
export async function merkAdminVarslerLest(id?: string): Promise<void> {
  const admin = await requireAdmin();
  if (typeof id === "string" && id.length > 0 && id.length <= 200) await markAdminVarselRead(admin.email, id);
  else if (id === undefined) await markAllAdminVarslerRead(admin.email);
}
