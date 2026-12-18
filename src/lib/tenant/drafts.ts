import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { siteDrafts } from "@/db/platform-schema";
import { platformDb } from "./registry";
import type { SiteDraft } from "./types";

/**
 * Drafts of a website from the website builder (Ryan 2026-11-24), in the register (table site_drafts).
 *
 * - A named draft («utkast») is the team's: everyone with access to the admin sees it, can open it,
 *   and it changes only when someone presses «Lagre». Several can be kept, so a team can weigh them.
 * - Each person has a working copy («arbeid») while they edit. It is what their own preview shows, and
 *   it is kept as they work so nothing is lost if the page is reloaded, but it is not a draft: nobody
 *   else sees it, and it becomes one only when it is saved.
 *
 * The content is checked before it gets here (cleanSite in self-serve.ts).
 */

export const MAX_DRAFTS = 20;

export interface DraftInfo {
  id: string;
  name: string;
  updatedBy: string;
  updatedAt: string;
}

export interface WorkingCopy {
  data: SiteDraft;
  /** The draft it was opened from; null = the published website */
  basedOn: string | null;
  /** Changed since it was opened or saved */
  changed: boolean;
}

const t = siteDrafts;

export async function listDrafts(tenantId: string): Promise<DraftInfo[]> {
  const rows = await platformDb()
    .select({ id: t.id, name: t.name, updatedBy: t.updatedBy, updatedAt: t.updatedAt })
    .from(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast")))
    .orderBy(desc(t.updatedAt));
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function draftData(tenantId: string, id: string): Promise<SiteDraft | null> {
  const [row] = await platformDb()
    .select({ data: t.data })
    .from(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast"), eq(t.id, id)));
  return row?.data ?? null;
}

export async function workingCopy(tenantId: string, ownerId: string): Promise<WorkingCopy | null> {
  const [row] = await platformDb()
    .select({ data: t.data, basedOn: t.basedOn, changed: t.changed })
    .from(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "arbeid"), eq(t.ownerId, ownerId)));
  return row ?? null;
}

export async function putWorkingCopy(tenantId: string, ownerId: string, copy: WorkingCopy, by: string): Promise<void> {
  await platformDb()
    .insert(t)
    .values({ tenantId, kind: "arbeid", ownerId, basedOn: copy.basedOn, changed: copy.changed, data: copy.data, createdBy: by, updatedBy: by })
    .onConflictDoUpdate({
      target: [t.tenantId, t.ownerId],
      targetWhere: sql`kind = 'arbeid'`,
      set: { basedOn: copy.basedOn, changed: copy.changed, data: copy.data, updatedBy: by, updatedAt: sql`now()` },
    });
}

export async function dropWorkingCopy(tenantId: string, ownerId: string): Promise<void> {
  await platformDb()
    .delete(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "arbeid"), eq(t.ownerId, ownerId)));
}

/** A new named draft; null when there are already as many as allowed */
export async function createDraft(tenantId: string, name: string, data: SiteDraft, by: string): Promise<string | null> {
  const [{ n }] = await platformDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast")));
  if (n >= MAX_DRAFTS) return null;
  const [row] = await platformDb().insert(t).values({ tenantId, kind: "utkast", name, data, createdBy: by, updatedBy: by }).returning({ id: t.id });
  return row.id;
}

/** Saves over a named draft; false when it is not there (deleted by someone else) */
export async function updateDraft(tenantId: string, id: string, data: SiteDraft, by: string): Promise<boolean> {
  const rows = await platformDb()
    .update(t)
    .set({ data, updatedBy: by, updatedAt: sql`now()` })
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast"), eq(t.id, id)))
    .returning({ id: t.id });
  return rows.length > 0;
}

/** A new name; «Lagret» (when and by whom) is about the content, so it stays */
export async function renameDraft(tenantId: string, id: string, name: string): Promise<void> {
  await platformDb()
    .update(t)
    .set({ name })
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast"), eq(t.id, id)));
}

/** Deletes a named draft; working copies opened from it keep their content, from the published website */
export async function deleteDraft(tenantId: string, id: string): Promise<void> {
  await platformDb()
    .delete(t)
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "utkast"), eq(t.id, id)));
  await platformDb()
    .update(t)
    .set({ basedOn: null, changed: true })
    .where(and(eq(t.tenantId, tenantId), eq(t.kind, "arbeid"), eq(t.basedOn, id)));
}

/** Changes every draft and working copy of a business the same way (a function switched on) */
export async function changeAllDrafts(tenantId: string, fn: (data: SiteDraft) => SiteDraft): Promise<void> {
  const rows = await platformDb().select({ id: t.id, data: t.data }).from(t).where(eq(t.tenantId, tenantId));
  for (const row of rows) await platformDb().update(t).set({ data: fn(row.data) }).where(eq(t.id, row.id));
}
