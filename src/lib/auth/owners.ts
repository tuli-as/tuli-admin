import { tenantSecret } from "@/lib/tenant/context";

/** Owners: always admins, set in ADMIN_EMAILS (comma separated, per business) so nobody can lock them out */
export async function ownerEmails(): Promise<string[]> {
  return ((await tenantSecret("ADMIN_EMAILS")) ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Tuli's own people (PLATFORM_ADMIN_EMAILS in the platform's Vercel project, comma separated): admins
 * in every business, for support, but never listed in the business's Admin → Tilganger.
 */
export function platformAdminEmails(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
