import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { connect } from "@/db/connect";

// Limits on login attempts for a business whose login the platform runs (src/lib/auth/bedrift.ts), counted in
// the business's own database so every server sees the same count (2026-11-29). Before this the limit was off:
// with `disableIpTracking` Better Auth skips rate limiting altogether, and its default store is each server's
// memory. The counts live in neon_auth.verification (no new table, no migration), one row per client and path,
// gone when the window has passed. The key is hashed, so no IP address is stored. Better Auth's own rules decide
// the numbers (sign-in and sign-up 3 per 10 s, codes and password reset 3 per 60 s, the rest 100 per 10 s).

type Db = ReturnType<typeof connect>;
type Row = Record<string, unknown>;
const rowsOf = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? [])) as Row[];

/** «rate-limit:<sha256 of ip|path>»: the same client and path, without the address itself */
export const rateLimitId = (key: string) => `rate-limit:${createHash("sha256").update(key).digest("base64url").slice(0, 32)}`;

/** The window as it stands, or null; for Better Auth's get/set path (its consume below is the one used) */
async function read(db: Db, id: string) {
  const [r] = rowsOf(await db.execute(sql`select value, "updatedAt" as at from neon_auth.verification where identifier = ${id} and "expiresAt" > now() order by "createdAt" limit 1`));
  return r ? { count: Number(r.value) || 0, lastRequest: new Date(String(r.at)).getTime() } : null;
}

export function rateLimitStorage(db: Db) {
  return {
    async get(key: string) {
      const r = await read(db, rateLimitId(key));
      return r ? { key, ...r } : null;
    },
    async set(key: string, value: { count: number; lastRequest: number }) {
      const id = rateLimitId(key);
      const updated = rowsOf(await db.execute(sql`update neon_auth.verification set value = ${String(value.count)}, "updatedAt" = now() where identifier = ${id} and "expiresAt" > now() returning 1`));
      if (!updated.length) await db.execute(sql`insert into neon_auth.verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt") values (gen_random_uuid(), ${id}, ${String(value.count)}, now() + interval '10 minutes', now(), now())`);
    },
    /**
     * One request against the window, in one statement: the row is locked while it is counted, so requests at
     * the same time cannot all pass on the same old count. A fixed window, opened by the first request.
     */
    async consume(key: string, rule: { window: number; max: number }) {
      const id = rateLimitId(key);
      const [r] = rowsOf(
        await db.execute(sql`
          with cur as (
            select id, value::int as n, "expiresAt" as until from neon_auth.verification
            where identifier = ${id} and "expiresAt" > now() order by "createdAt" limit 1 for update
          ),
          upd as (
            update neon_auth.verification v set value = (cur.n + 1)::text, "updatedAt" = now()
            from cur where v.id = cur.id and cur.n < ${rule.max} returning 1 as ok
          ),
          ins as (
            insert into neon_auth.verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
            select gen_random_uuid(), ${id}, '1', now() + make_interval(secs => ${rule.window}), now(), now()
            where not exists (select 1 from cur)
            returning 1 as ok
          )
          select (select ok from upd) as upd, (select ok from ins) as ins,
                 greatest(0, ceil(extract(epoch from ((select until from cur) - now()))))::int as retry
        `)
      );
      const allowed = Boolean(r?.upd || r?.ins);
      return { allowed, retryAfter: allowed ? null : Number(r?.retry ?? rule.window) || rule.window };
    },
  };
}
