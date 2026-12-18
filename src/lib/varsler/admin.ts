import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { notTeam, teamEmails } from "@/lib/admin/customers";
import { getSetting, setSetting } from "@/lib/settings";
import type { TenantModules } from "@/lib/tenant/types";
import { getTenant } from "@/lib/tenant/context";
import { tuliNyttFor } from "./tuli-nytt";
import { allLest, markLest, parseLest, serializeLest, sortVarsler, VARSEL_DAGER, VARSEL_PER_SLAG, type Varsel, type VarselListe } from "./types";
import { pluginVarsler } from "@/plugins/server";

// The notifications in a business's admin (Ryan 2026-11-27): new orders, gift cards, bookings and
// customers from its own database, for the plugins it has on, and «Nytt fra Tuli». What each person has
// read (clicked) is kept in the business's app_settings (one row per admin e-mail), so no new table.

const DAY_MS = 86_400_000;

const seenKey = (email: string) => `varsler-sett:${email.trim().toLowerCase()}`;


export async function adminVarsler(email: string, modules: TenantModules, canSee: (href: string) => boolean = () => true): Promise<VarselListe> {
  const since = new Date(Date.now() - VARSEL_DAGER * DAY_MS);
  const [lest, created, ...lists] = await Promise.all([
    getSetting(seenKey(email)),
    // When the business was made: Tuli's news from before that is not shown
    getTenant().then((t) => t.createdAt ?? null).catch(() => null),
    // Orders, gift cards, bookings and course sign-ups: from the plugins that are on (`varsler` in src/plugins/<id>/server.ts)
    pluginVarsler(modules, since),
    customers(since, Boolean(modules.club)),
  ]);
  const all = [...lists.flat(), ...tuliNytt(since, created)].filter((v) => !v.href?.startsWith("/admin") || canSee(v.href));
  return sortVarsler(all, parseLest(lest));
}

/** The person clicked one notification */
export async function markAdminVarselRead(email: string, id: string): Promise<void> {
  const lest = parseLest(await getSetting(seenKey(email)));
  const next = markLest(lest, id);
  if (next !== lest) await setSetting(seenKey(email), serializeLest(next));
}

/** «Merk alle som lest» */
export async function markAllAdminVarslerRead(email: string): Promise<void> {
  await setSetting(seenKey(email), serializeLest(allLest()));
}

/**
 * New customer accounts, and with the club on, members who joined. Someone who made an account and
 * joined at once shows once, as a member. Neon Auth can be in another database (tulitest borrows
 * another business's login): then there is nothing to show.
 */
async function customers(since: Date, club: boolean): Promise<Varsel[]> {
  try {
    const team = await teamEmails();
    const { rows } = await getDb().execute<{ id: string; name: string | null; created_at: Date | string; joined_at: Date | string | null }>(sql`
      select u.id::text as id, u.name, u."createdAt" as created_at,
        (select m.joined_at from club_members m where m.user_id = u.id::text and m.left_at is null) as joined_at
      from neon_auth."user" u
      where coalesce(u.banned, false) = false and ${notTeam(sql`u.email`, team)} and u."createdAt" >= ${since}
      order by u."createdAt" desc
      limit ${VARSEL_PER_SLAG}
    `);
    const accounts: Varsel[] = rows.map((r) => {
      const member = club && r.joined_at != null;
      return {
        id: `kunde-${r.id}`,
        kind: member ? "medlem" : "kunde",
        title: member ? "Nytt medlem i kundeklubben" : "Ny kunde",
        text: r.name?.trim() || undefined,
        at: new Date(r.created_at).toISOString(),
        href: "/admin/kunder",
      };
    });
    if (!club) return accounts;
    // Customers from before who joined the club lately
    const { rows: joined } = await getDb().execute<{ id: string; name: string; joined_at: Date | string }>(sql`
      select m.user_id as id, m.name, m.joined_at
      from club_members m join neon_auth."user" u on u.id::text = m.user_id
      where m.left_at is null and m.joined_at >= ${since} and u."createdAt" < m.joined_at - interval '1 day'
      order by m.joined_at desc
      limit ${VARSEL_PER_SLAG}
    `);
    return [
      ...accounts,
      ...joined.map((r): Varsel => ({
        id: `medlem-${r.id}`,
        kind: "medlem",
        title: "Nytt medlem i kundeklubben",
        text: r.name?.trim() || undefined,
        at: new Date(r.joined_at).toISOString(),
        href: "/admin/kunder",
      })),
    ];
  } catch (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
}

function tuliNytt(since: Date, created: Date | null): Varsel[] {
  return tuliNyttFor(new Date(), since, created).map((n) => ({
    id: `tuli-${n.id}`,
    kind: "tuli",
    title: n.title,
    text: n.text,
    // Midday, so the news sorts after what happened in the morning the same day
    at: `${n.date}T12:00:00.000Z`,
    href: n.href,
  }));
}

/** Postgres "relation does not exist", also when Drizzle wraps it */
function isMissingTable(error: unknown): boolean {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: string }).code === "42P01") return true;
  }
  return false;
}
