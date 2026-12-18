"use server";

import { ownerEmails, requireAdmin } from "@/lib/auth/admin";
import { addAdmin, removeAdmin, setAccess } from "@/lib/admin/access";
import { AREA_IDS, GIVEN_ROLES, isRole, type Area, type Role } from "@/lib/auth/roles";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { afterForTenant, getSite } from "@/lib/tenant/context";
import { sendInvite } from "@/lib/email/invite";
import { SUBSCRIPTION_EVENTS } from "@/closed/subscription-server";

export interface AccessFormState {
  error?: string;
  added?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addAdminAction(_prev: AccessFormState, formData: FormData): Promise<AccessFormState> {
  const admin = await requireAdmin("/admin/tilganger");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) return { error: "Skriv inn en gyldig e-postadresse." };
  const role = String(formData.get("role") ?? "admin");
  if (!isRole(role) || !GIVEN_ROLES.some((r) => r.id === role)) return { error: "Velg en rolle." };
  await addAdmin(email, admin.email, role);
  // The subscription follows the number of users
  if (SUBSCRIPTION_EVENTS) await afterForTenant(SUBSCRIPTION_EVENTS.usersChanged);
  // An e-mail with the link to the admin login on the business's own address
  const site = await getSite();
  const loginUrl = `${site.siteUrl.replace(/\/$/, "")}/admin/logg-inn`;
  await afterForTenant(() => sendInvite({ to: email, company: site.companyName, inviter: admin.name || admin.email, loginUrl }));
  await revalidateSitePath("/admin/tilganger");
  return { added: email };
}

export async function removeAdminAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/tilganger");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  // Owners are set in the environment, and nobody can remove their own access by mistake
  if ((await ownerEmails()).includes(email) || email === admin.email.toLowerCase()) return;
  await removeAdmin(email);
  if (SUBSCRIPTION_EVENTS) await afterForTenant(SUBSCRIPTION_EVENTS.usersChanged);
  await revalidateSitePath("/admin/tilganger");
}

/** A person's role, and which areas they may open (Tilganger, Ryan 2026-11-29); the error, or null */
export async function setAccessAction(email: string, role: Role, areas: Area[] | null): Promise<string | null> {
  const admin = await requireAdmin("/admin/tilganger");
  const who = email.trim().toLowerCase();
  // The owners' access is set at the sign-up, and nobody changes their own (and so locks themselves out)
  if ((await ownerEmails()).includes(who)) return "Eieren har alltid tilgang til alt.";
  if (who === admin.email.toLowerCase()) return "Du kan ikke endre din egen rolle. Be en annen med tilgang til Tilganger.";
  if (!GIVEN_ROLES.some((r) => r.id === role)) return "Velg en rolle.";
  const chosen = areas ? AREA_IDS.filter((a) => areas.includes(a) && a !== "abonnement") : null;
  if (chosen && chosen.length === 0) return "Velg minst ett område, eller fjern tilgangen.";
  await setAccess(who, role, chosen);
  await revalidateSitePath("/admin/tilganger");
  return null;
}
