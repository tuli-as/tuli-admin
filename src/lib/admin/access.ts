import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ownerEmails, platformAdminEmails } from "@/lib/auth/owners";
import { areasFor, isRole, roleOf, type Area, type Role } from "@/lib/auth/roles";

export interface AdminAccess {
  email: string;
  /** From ADMIN_EMAILS: cannot be removed in the admin */
  owner: boolean;
  addedBy: string;
  addedAt: Date | null;
  /** Name from the user's account; null when no account exists yet */
  name: string | null;
  /** «eier» for the owners; what Tilganger says for the others (src/lib/auth/roles.ts) */
  role: Role;
  /** The areas they may open */
  areas: Area[];
  /** Some areas taken away or given, so not only the role's */
  custom: boolean;
}

export async function listAdminAccess(): Promise<AdminAccess[]> {
  const db = getDb();
  const owners = await ownerEmails();
  const rows = await db.select().from(schema.adminUsers).orderBy(asc(schema.adminUsers.addedAt));
  // Tuli's people have access everywhere but are not listed; who they added shows as "Tuli"
  const tuli = new Set(platformAdminEmails());
  const emails = [...new Set([...owners, ...rows.map((r) => r.email)])].filter((e) => !tuli.has(e));
  if (emails.length === 0) return [];
  const { rows: accounts } = await db.execute<{ email: string; name: string | null }>(
    sql`select lower(email) as email, name from neon_auth."user" where lower(email) in (${sql.join(
      emails.map((e) => sql`${e}`),
      sql`, `
    )})`
  );
  return emails.map((email) => {
    const row = rows.find((r) => r.email === email);
    const account = accounts.find((a) => a.email === email);
    return {
      email,
      owner: owners.includes(email),
      addedBy: row?.addedBy && tuli.has(row.addedBy.toLowerCase()) ? "Tuli" : (row?.addedBy ?? ""),
      addedAt: row?.addedAt ?? null,
      name: account ? account.name || "" : null,
      ...accessOf(owners.includes(email), row),
    };
  });
}

/** The role and areas of a person, from their row (a database without the role columns: «admin») */
function accessOf(owner: boolean, row?: { role?: string | null; areas?: string[] | null }): { role: Role; areas: Area[]; custom: boolean } {
  if (owner) return { role: "eier", areas: areasFor("eier"), custom: false };
  const role: Role = isRole(row?.role) && row.role !== "eier" ? row.role : "admin";
  return { role, areas: areasFor(role, row?.areas), custom: Boolean(row?.areas?.length) };
}

export async function addAdmin(email: string, addedBy: string, role: Role = "admin") {
  await getDb().insert(schema.adminUsers).values({ email, addedBy, role }).onConflictDoNothing();
}

/**
 * A person's role, and the areas they may open when not the role's own set (Tilganger, Ryan 2026-11-29).
 * The same set as the role's is kept as null, so a later change to the role's areas reaches them too.
 */
export async function setAccess(email: string, role: Role, areas: Area[] | null) {
  const own = areas && [...areas].sort().join(",") !== [...roleOf(role).areas].filter((a) => a !== "abonnement").sort().join(",") ? areas : null;
  await getDb().update(schema.adminUsers).set({ role, areas: own }).where(eq(schema.adminUsers.email, email));
}

export async function removeAdmin(email: string) {
  await getDb().delete(schema.adminUsers).where(eq(schema.adminUsers.email, email));
}
