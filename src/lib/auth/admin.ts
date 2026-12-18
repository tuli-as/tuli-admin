import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { PATH_HEADER } from "@/lib/tenant/constants";
import { areaForPath, canOpen } from "./roles";
import { getAuth, isAuthConfigured } from "./server";
import { ownerEmails, platformAdminEmails } from "./owners";
import { DRIFT_COOKIE, verifyDriftSession } from "./drift-pass";
import { driftSessionOpen } from "@/lib/drift/okter";
import { getTenantId } from "@/lib/tenant/context";
import { appAdminDevice, authUser } from "@/lib/app/session";
import { accessForEmail, isAdminEmail, type AdminAccess } from "./admin-access";

// Anyone can create a Neon Auth user through /api/auth, so being logged in is not enough:
// admin access also requires the e-mail to be an owner (ADMIN_EMAILS, comma separated), to have
// been given access in the admin (table admin_users, Admin → Tilganger), or to be one of Tuli's
// people (PLATFORM_ADMIN_EMAILS, not shown in Tilganger).

export interface AdminUser {
  id: string;
  email: string;
  name: string;
}

export { ownerEmails };
// The access rules without Next (scripts and the keys for AI assistants use them too)
export { accessForEmail, getAdminEmails, isAdminEmail, type AdminAccess } from "./admin-access";

/** One of Tuli's own people (PLATFORM_ADMIN_EMAILS): they set up what the businesses do not, such as shipping */
export function isTuliAdmin(admin: AdminUser | null): boolean {
  return !!admin && platformAdminEmails().includes(admin.email.trim().toLowerCase());
}

/**
 * The logged-in admin, or null if not logged in / not an admin. Looked up once per request: the
 * admin frame and the page both ask, and each lookup is a trip to the login service.
 */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  if (await isAuthConfigured()) {
    const { data } = await (await getAuth()).getSession();
    const user = data?.user;
    // Only a confirmed e-mail: anyone can sign up with an address without proving it is theirs
    // (sikkerhetsgjennomgangen 2026-12-16). A code on e-mail or Google confirms it.
    if (user?.emailVerified && (await isAdminEmail(user.email))) return { id: user.id, email: user.email, name: user.name?.trim() || user.email.split("@")[0] };
  }
  return (await appAdmin()) ?? driftAdmin();
});

/**
 * Someone logged in with the Tuli app (src/lib/app/pass.ts, docs/mobilapp.md): the phone's row is in
 * the business's app_enheter, and the e-mail still has access here, checked like any login. The same
 * user id as on the web when the person has a login here. Not a fresh login, and not the journal.
 */
const appAdmin = cache(async (): Promise<AdminUser | null> => {
  const device = await appAdminDevice();
  if (!device || !(await isAdminEmail(device.email))) return null;
  const user = await authUser(device.email);
  return { id: user?.id ?? `app:${device.email}`, email: device.email, name: user?.name || device.email.split("@")[0] };
});

/**
 * One of Tuli's people who came in from the platform's panel («Åpne admin», src/lib/auth/drift-pass.ts):
 * no login at the business, so the id is «tuli:<e-mail>» (their own working copy in Sider). Not a
 * fresh login (src/lib/tenant/delete-business.ts asks the business's own login) and not the journal.
 */
export const driftAdmin = cache(async (): Promise<AdminUser | null> => {
  const value = (await cookies()).get(DRIFT_COOKIE)?.value;
  if (!value) return null;
  const bedrift = await getTenantId();
  const s = verifyDriftSession(value, process.env.PLATFORM_AUTH_SECRET?.trim(), { bedrift, allowed: platformAdminEmails() });
  // Only while its row is in the register: «Logg ut overalt» in the panel deletes it (src/lib/drift/okter.ts)
  if (!s || !(await driftSessionOpen(s.okt, s.email, bedrift))) return null;
  return { id: `tuli:${s.email}`, email: s.email, name: s.name || s.email };
});

/**
 * The logged-in admin's role and areas (Ryan 2026-11-29). Owners (ADMIN_EMAILS) and Tuli's people have
 * everything; the others have what Tilganger says. A database without the role columns yet (migration
 * 0044 not run) gives «admin», which is what everyone had before roles.
 */
export const getAdminAccess = cache(async (): Promise<AdminAccess | null> => {
  const admin = await getAdmin();
  return admin ? accessForEmail(admin.email) : null;
});

/** The admin address of this request, as the proxy saw it */
async function currentPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? "";
}

/** For admin pages: redirects to the login page unless the visitor is an admin, and home when their role does not open the page. */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (admin) {
    const access = await getAdminAccess();
    const path = await currentPath();
    if (access && path && !canOpen(path, access.areas)) redirect(`/admin?ingen-tilgang=${areaForPath(path) ?? ""}`);
    return admin;
  }
  if ((await isAuthConfigured())) {
    const { data } = await (await getAuth()).getSession();
    if (data?.user && !data.user.emailVerified && (await isAdminEmail(data.user.email))) redirect("/admin/logg-inn?grunn=bekreft");
    if (data?.user) {
      // Logged in, but the e-mail has no admin access
      console.warn("[admin-auth] logged in without admin access", { email: data.user.email });
      redirect("/admin/logg-inn?grunn=ingen-tilgang");
    }
  }
  redirect("/admin/logg-inn");
}

/** For route handlers (downloads): the admin when their role opens `area`, else null */
export async function adminFor(area: string): Promise<AdminUser | null> {
  const admin = await getAdmin();
  const access = admin ? await getAdminAccess() : null;
  return admin && access && canOpen(area, access.areas) ? admin : null;
}

/**
 * For server actions and API routes: throws unless the caller is an admin whose role opens `area` (the
 * admin address the action belongs to, such as "/admin/produkter"), or, without it, the page the action
 * was sent from. Actions pass their own area, so an action cannot be sent from a page the role opens.
 */
export async function requireAdmin(area?: string): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) throw new Error("Ikke tilgang");
  const access = await getAdminAccess();
  const path = area ?? (await currentPath());
  if (access && path && !canOpen(path, access.areas)) throw new Error("Rollen din har ikke tilgang til dette. Spør eieren av bedriften.");
  return admin;
}
