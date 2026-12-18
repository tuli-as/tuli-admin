import "server-only";
import { and, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ownerEmails, platformAdminEmails } from "@/lib/auth/owners";
import { areasFor, isRole } from "@/lib/auth/roles";
import { afterForTenant, getTenant } from "@/lib/tenant/context";
import { sendExpo } from "./expo";
import { pushToDrift } from "./drift";
import { areaOfKind, channelOfKind, driftKindOf, kindsForModules, type AdminPushKind, type PushUrgency } from "./kinds";
import { driftMirrorText, pushAllowed, type PushText } from "./text";

// Push to the phones logged in to this business's admin with the Tuli app (docs/mobilapp.md): the
// rows in the business's own app_enheter, only to people whose role opens the kind's area
// (src/lib/auth/roles.ts), and who have not turned the kind off. Tuli's own people get none from the
// businesses, only from drift. Never throws: a payment or a booking does not wait for or fail on it.

/** The area sets of the people with access here, by e-mail (the same sources as getAdminAccess) */
async function accessByEmail(emails: string[]) {
  const owners = new Set(await ownerEmails());
  const rows = emails.length
    ? await getDb().select({ email: schema.adminUsers.email, role: schema.adminUsers.role, areas: schema.adminUsers.areas }).from(schema.adminUsers).where(inArray(schema.adminUsers.email, emails))
    : [];
  const map = new Map<string, string[]>();
  for (const e of emails) if (owners.has(e)) map.set(e, areasFor("eier"));
  for (const r of rows) {
    if (map.has(r.email)) continue;
    const role = isRole(r.role) && r.role !== "eier" ? r.role : "admin";
    map.set(r.email, areasFor(role, r.areas));
  }
  return map;
}

export async function pushToAdmins(kind: AdminPushKind, text: PushText, urgency: PushUrgency = "active"): Promise<void> {
  try {
    const tenant = await getTenant();
    // A kind of a function the business does not have (the settings do not show it either)
    if (!kindsForModules(tenant.modules).some((k) => k.id === kind)) return;
    // Tuli's own people see the businesses' sales, bookings and customers in drift (Ryan 2026-11-30),
    // whether or not the business has phones with the app
    const drift = driftKindOf(kind);
    if (drift) await pushToDrift(drift, driftMirrorText(tenant.name, tenant.id, text));
    const t = schema.appEnheter;
    const rows = await getDb()
      .select({ id: t.id, email: t.email, token: t.pushToken })
      .from(t)
      .where(and(isNotNull(t.pushToken), sql`not (${kind} = any(${t.varslerAv}))`));
    if (!rows.length) return;
    const tuli = platformAdminEmails();
    const forAll = process.env.APP_PUSH_FOR_ALL === "1";
    const access = await accessByEmail([...new Set(rows.map((r) => r.email))]);
    const area = areaOfKind(kind);
    const to = rows.filter((r) => !tuli.includes(r.email) && access.get(r.email)?.includes(area) && pushAllowed(r.email, tuli, forAll));
    if (!to.length) return;
    const { gone } = await sendExpo(
      to.map((r) => ({ to: r.token!, title: tenant.name, body: text.body, data: { bedrift: tenant.id, href: text.href, kind }, channelId: channelOfKind(kind), interruptionLevel: urgency })),
    );
    if (gone.length) await getDb().update(t).set({ pushToken: null }).where(inArray(t.pushToken, gone));
    console.info("[push] sent to the admin", { bedrift: tenant.id, kind, phones: to.length });
  } catch (error) {
    // A business without the table yet (migration 0045 not run) has no phones
    console.error("[push] could not send", { kind, error: String(error).slice(0, 200) });
  }
}

/** After the answer, with the business: the caller never waits */
export async function pushToAdminsLater(kind: AdminPushKind, text: PushText, urgency: PushUrgency = "active"): Promise<void> {
  try {
    await afterForTenant(() => pushToAdmins(kind, text, urgency));
  } catch (error) {
    console.error("[push] could not schedule", { kind, error: String(error).slice(0, 200) });
  }
}
