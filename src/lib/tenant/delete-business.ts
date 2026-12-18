import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { del, list } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { getAuth } from "@/lib/auth/server";
import { ownerEmails, type AdminUser } from "@/lib/auth/admin";
import { getTenant, tenantRowTag } from "./context";
import { blobKey } from "./platform-keys";
import { deprovision } from "./provision";
import { forgetTenant } from "./registry";
import { platformFrom } from "@/lib/email/platform-sender";
import { testHostFor } from "./hosts";
import { SUBSCRIPTION_EVENTS } from "@/closed/subscription-server";
import { resendPost } from "@/lib/email/resend";
import { RECORD_PLUGINS } from "@/plugins/registry";

// Admin → Min konto (src/app/admin/(beskyttet)/konto): an admin leaves the business, or the owner of
// a business that signed up itself deletes it with all its data. Businesses set up by Tuli,
// and businesses with a function that keeps such records (`keepsRecords`), are never deleted from here: the law decides how
// long those records are kept (bokføringsloven, kassasystemlova, pasientjournalloven), so Tuli handles it.

/** How recent the login must be before deleting: someone at an unlocked screen cannot delete everything */
const FRESH_LOGIN_MINUTES = 30;

export type DeleteBlock = "satt-opp-av-tuli" | "ikke-eier" | "oppbevaring" | null;

/** Why this admin may not delete the business, or null */
export async function deleteBlock(admin: AdminUser): Promise<DeleteBlock> {
  const tenant = await getTenant();
  if (tenant.createdVia !== "registrering") return "satt-opp-av-tuli";
  if (!(await ownerEmails()).includes(admin.email.toLowerCase())) return "ikke-eier";
  if (RECORD_PLUGINS.some((p) => tenant.modules[p.id])) return "oppbevaring";
  return null;
}

async function freshLogin(): Promise<boolean> {
  const { data } = await (await getAuth()).getSession();
  const created = data?.session?.createdAt ? new Date(data.session.createdAt).getTime() : 0;
  return Date.now() - created < FRESH_LOGIN_MINUTES * 60_000;
}

/** Removes the files in Tuli's shared Blob store under the business's folder */
async function deleteFiles(): Promise<void> {
  const key = await blobKey();
  // A business with its own store keeps its files there; only Tuli's shared store is cleared here
  if (!key?.prefix) return;
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: key.prefix, token: key.token, cursor, limit: 1000 });
    if (page.blobs.length) await del(page.blobs.map((b) => b.url), { token: key.token });
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}

/**
 * Deletes the business: its database with everything in it (customers, orders, products, bookings,
 * the logins), its files, its keys and its place in the register. Cannot be undone.
 */
export async function deleteOwnBusiness(admin: AdminUser, confirmation: string): Promise<string | null> {
  const block = await deleteBlock(admin);
  if (block) return "Bare eieren kan slette bedriften. Ta kontakt med Tuli.";
  const tenant = await getTenant();
  if (confirmation.trim().toLowerCase() !== tenant.id) return `Skriv ${tenant.id} for å bekrefte.`;
  if (!(await freshLogin())) return "Logg ut og inn igjen, så kan du slette bedriften de neste 30 minuttene.";
  // Nothing more is charged for a business that is gone
  await SUBSCRIPTION_EVENTS?.businessDeleted(tenant);
  await deleteFiles();
  await deprovision(tenant.id);
  // The public pages are kept ready-made (ISR); without this the old site goes on being shown after
  // the business is gone, since rebuilding it fails and the old copy stays
  forgetTenant(tenant.id, [...tenant.domains, testHostFor(tenant.id) ?? []].flat());
  updateTag(tenantRowTag(tenant.id));
  revalidatePath(`/sites/${tenant.id}`, "layout");
  await notifyTuli(`${tenant.name} har slettet kontoen`, `${tenant.name} (${tenant.id}, org.nr. ${tenant.orgNumber ?? "ingen"}) ble slettet av eieren ${admin.email}, med databasen, filene og nøklene.`);
  console.info("[delete-business] deleted by owner", { tenant: tenant.id });
  return null;
}

/** An admin who is not an owner leaves the business: the access is removed, the login stays a customer login */
export async function leaveBusiness(admin: AdminUser): Promise<string | null> {
  if ((await ownerEmails()).includes(admin.email.toLowerCase())) return "Eieren kan ikke fjerne sin egen tilgang. Slett bedriften i stedet, eller ta kontakt med Tuli.";
  if (!hasDatabase()) return "Kunne ikke fjerne tilgangen.";
  const removed = await getDb().delete(schema.adminUsers).where(eq(schema.adminUsers.email, admin.email.toLowerCase())).returning({ email: schema.adminUsers.email });
  if (!removed.length) return "Tilgangen din er gitt av Tuli. Ta kontakt med Tuli for å fjerne den.";
  return null;
}

async function notifyTuli(subject: string, text: string): Promise<void> {
  const key = process.env.PLATFORM_RESEND_API_KEY;
  const to = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  if (!key || !to.length) return;
  await resendPost("/emails", key, { from: platformFrom("Tuli"), to, subject, text }).catch((error) => console.error("[delete-business] e-mail to Tuli failed", { error: String(error) }));
}
