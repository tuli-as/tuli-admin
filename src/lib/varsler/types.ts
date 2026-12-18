// Notifications in the header of the admin and of drift (Ryan 2026-11-27): the bell shows what has
// happened lately, newest first, and how many of them the person has not read (clicked) yet.
// Shared by the server (src/lib/varsler/admin.ts, drift.ts) and the bell (src/components/admin/Varsler.tsx).

export type VarselKind = "ordre" | "gavekort" | "time" | "kunde" | "medlem" | "tuli" | "registrering" | "modul" | "chat" | "henvendelse" | "prøve" | "kurs";

export interface Varsel {
  /** Stable across fetches, so React keeps the rows (e.g. "ordre-1048") */
  id: string;
  kind: VarselKind;
  title: string;
  text?: string;
  /** When it happened, ISO */
  at: string;
  href?: string;
  /** Opens in a new tab (a link away from the panel) */
  external?: boolean;
}

export interface VarselListe {
  items: (Varsel & { read: boolean })[];
  /** How many of the items are not read */
  unread: number;
}

/**
 * What a person has read (Ryan 2026-11-28: a notification is read when it is clicked, not when the list
 * opens). Everything up to `since` is read («Merk alle som lest», and the old «seen» from before), and
 * after it the ids clicked one by one.
 */
export interface LestStatus {
  since: string | null;
  ids: string[];
}

/** How far back the list goes */
export const VARSEL_DAGER = 14;
/** At most this many of each kind, fetched from the database */
export const VARSEL_PER_SLAG = 10;
/** At most this many in the list */
export const MAKS_VARSLER = 30;
/** At most this many clicked ids are kept (the oldest go first; they have long since left the list) */
export const MAKS_LESTE = 60;

const validDate = (s: unknown): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s));

/** Stored as JSON; a bare date is the «seen» from before, when opening the list read everything */
export function parseLest(raw: string | null | undefined): LestStatus {
  if (!raw) return { since: null, ids: [] };
  if (validDate(raw)) return { since: raw, ids: [] };
  try {
    const value = JSON.parse(raw) as Partial<LestStatus>;
    return {
      since: validDate(value.since) ? value.since : null,
      ids: Array.isArray(value.ids) ? value.ids.filter((id): id is string => typeof id === "string").slice(-MAKS_LESTE) : [],
    };
  } catch {
    return { since: null, ids: [] };
  }
}

export const serializeLest = (status: LestStatus) => JSON.stringify(status);

/** One more notification read */
export function markLest(status: LestStatus, id: string): LestStatus {
  if (status.ids.includes(id)) return status;
  return { since: status.since, ids: [...status.ids, id].slice(-MAKS_LESTE) };
}

/** Everything up to now read */
export const allLest = (now = new Date()): LestStatus => ({ since: now.toISOString(), ids: [] });

/** Newest first, at most MAKS_VARSLER, each marked read or not */
export function sortVarsler(items: Varsel[], lest: LestStatus): VarselListe {
  const since = lest.since ? Date.parse(lest.since) : NaN;
  const ids = new Set(lest.ids);
  const sorted = [...items]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAKS_VARSLER)
    .map((v) => ({ ...v, read: ids.has(v.id) || (!Number.isNaN(since) && Date.parse(v.at) <= since) }));
  return { items: sorted, unread: sorted.filter((v) => !v.read).length };
}
