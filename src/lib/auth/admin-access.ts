import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { areasFor, isRole, type Area, type Role } from "./roles";
import { ownerEmails, platformAdminEmails } from "./owners";

// Who has admin access at the current business, and to what: the rules behind the admin's login
// (src/lib/auth/admin.ts) without Next's request functions, so the keys for AI assistants
// (src/lib/api/keys.ts) and scripts use the very same rules.

/** Owners and everyone given access in the admin. Loaded once per request. */
export const getAdminEmails = cache(async (): Promise<Set<string>> => {
  const emails = new Set([...(await ownerEmails()), ...platformAdminEmails()]);
  if (hasDatabase()) {
    try {
      const rows = await getDb().select({ email: schema.adminUsers.email }).from(schema.adminUsers);
      for (const r of rows) emails.add(r.email);
    } catch (error) {
      // Owners can still log in if the database is unavailable
      console.error("[admin-auth] could not load admin users", { error: String(error) });
    }
  }
  return emails;
});

export async function isAdminEmail(email: string | null | undefined): Promise<boolean> {
  return !!email && (await getAdminEmails()).has(email.trim().toLowerCase());
}

export interface AdminAccess {
  role: Role;
  /** The areas of the admin they may open (roles.ts) */
  areas: Area[];
}

/**
 * The role and areas of an e-mail that has admin access here, or null when it has none (any more).
 * The same rules as a login; also used for the keys an admin makes for AI assistants (src/lib/api/keys.ts),
 * so a key never opens more than its maker can, and stops when the maker loses access.
 */
export async function accessForEmail(rawEmail: string): Promise<AdminAccess | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!(await isAdminEmail(email))) return null;
  if ((await ownerEmails()).includes(email) || platformAdminEmails().includes(email)) return { role: "eier", areas: areasFor("eier") };
  try {
    const [row] = await getDb().select({ role: schema.adminUsers.role, areas: schema.adminUsers.areas }).from(schema.adminUsers).where(eq(schema.adminUsers.email, email));
    const role: Role = isRole(row?.role) && row.role !== "eier" ? row.role : "admin";
    return { role, areas: areasFor(role, row?.areas) };
  } catch (error) {
    // Never more access than we know of: without the role, no access until the database answers
    console.error("[admin-auth] could not read the role", { error: String(error) });
    return null;
  }
}

