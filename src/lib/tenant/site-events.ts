import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { siteDrafts, siteEvents } from "@/db/platform-schema";
import type { AdminUser } from "@/lib/auth/admin";
import { getTenantId } from "./context";
import { platformDb } from "./registry";

/**
 * The website's change log (Ryan 2026-11-29, table site_events): what happened and who did it, for
 * «Siste endringer» on Nettside. Written after the change itself has gone through, and never in the way of
 * it: a log that cannot be written is only a line in the server's log. Later Tuli's AI writes here too.
 */

/**
 * The table is not there (the register's migration 0006 has not run yet): not an error to show, the log
 * is simply empty until it is
 */
function noTable(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } } | null)?.cause;
  return cause?.code === "42P01" || /site_events" does not exist/.test(String(cause ?? error));
}

export type SiteEventKind =
  | "publisert"
  | "tatt-ned"
  | "utkast-laget"
  | "utkast-lagret"
  | "utkast-slettet"
  | "bedriften"
  | "butikk"
  | "side"
  | "funksjon";

export interface SiteEvent {
  id: string;
  at: string;
  by: string;
  kind: SiteEventKind;
  text: string;
}

/** Notes a change to the business's website, by this admin */
export async function logSiteEvent(admin: AdminUser | null, kind: SiteEventKind, text: string): Promise<void> {
  try {
    const tenantId = await getTenantId();
    await platformDb()
      .insert(siteEvents)
      .values({ tenantId, by: admin ? admin.name || admin.email : "", byId: admin?.id ?? null, kind, text: text.slice(0, 200) });
  } catch (error) {
    if (!noTable(error)) console.error("[nettside] could not write the change log", { kind, error: String(error) });
  }
}

/** The newest changes, newest first; empty when they cannot be read */
export async function listSiteEvents(tenantId: string, limit = 12): Promise<SiteEvent[]> {
  try {
    const rows = await platformDb()
      .select({ id: siteEvents.id, at: siteEvents.at, by: siteEvents.by, kind: siteEvents.kind, text: siteEvents.text })
      .from(siteEvents)
      .where(eq(siteEvents.tenantId, tenantId))
      .orderBy(desc(siteEvents.at))
      .limit(limit);
    return rows.map((r) => ({ ...r, kind: r.kind as SiteEventKind, at: r.at.toISOString() }));
  } catch (error) {
    if (!noTable(error)) console.error("[nettside] could not read the change log", { error: String(error) });
    return [];
  }
}

export interface Worker {
  ownerId: string;
  by: string;
  at: string;
  /** Has changes that are not saved in a draft */
  changed: boolean;
  /** The draft they work in (null = the published website) */
  basedOn: string | null;
  /** Changed something in the last quarter of an hour: working on it now */
  active: boolean;
}

/**
 * Who works on the website: everyone with a working copy in the builder (drafts.ts) touched in the last
 * two weeks, newest first. A working copy is kept a moment after each change, so its time is when they
 * last changed something.
 */
export async function listWorkers(tenantId: string): Promise<Worker[]> {
  try {
    const since = new Date(Date.now() - 14 * 24 * 3600 * 1000);
    const rows = await platformDb()
      .select({ ownerId: siteDrafts.ownerId, by: siteDrafts.updatedBy, at: siteDrafts.updatedAt, changed: siteDrafts.changed, basedOn: siteDrafts.basedOn })
      .from(siteDrafts)
      .where(and(eq(siteDrafts.tenantId, tenantId), eq(siteDrafts.kind, "arbeid"), gt(siteDrafts.updatedAt, since)))
      .orderBy(desc(siteDrafts.updatedAt));
    const now = Date.now();
    return rows.map((r) => ({ ownerId: r.ownerId ?? "", by: r.by, at: r.at.toISOString(), changed: r.changed, basedOn: r.basedOn, active: now - r.at.getTime() < 15 * 60 * 1000 }));
  } catch (error) {
    console.error("[nettside] could not read who works on the website", { error: String(error) });
    return [];
  }
}
