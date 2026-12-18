import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { accessForEmail } from "@/lib/auth/admin-access";
import { getTenant } from "@/lib/tenant/context";
import { bearerKey, hashKey, keyPrefix, newKeyValue } from "./key-format";
import { effectiveScopes, grantableScopes, isHealthBusiness, isScope, type Scope, type ScopeContext } from "./scopes";

// Keys for AI assistants (MCP) and the API, in the business's own database (docs/mcp.md). The business comes
// from the address, as everywhere (src/proxy.ts, getTenant()), and the key is looked up only in that
// business's database: a key made at one business can never open another.

export type ApiKey = typeof schema.apiNokler.$inferSelect;

/** The permissions the admin `email` can give a key at this business now */
export async function scopeContextFor(email: string): Promise<ScopeContext | null> {
  const [access, tenant] = await Promise.all([accessForEmail(email), getTenant()]);
  if (!access) return null;
  return { areas: access.areas, modules: tenant.modules, health: isHealthBusiness(tenant) };
}

/** Makes a key and returns it once; only its hash is kept. Permissions beyond the maker's are left out. */
export async function createKey(input: { navn: string; tilganger: string[]; lagetAv: string }): Promise<{ id: string; key: string; tilganger: Scope[] } | { error: string }> {
  const ctx = await scopeContextFor(input.lagetAv);
  if (!ctx) return { error: "Du har ikke tilgang." };
  const allowed = new Set(grantableScopes(ctx));
  const tilganger = input.tilganger.filter((s): s is Scope => isScope(s) && allowed.has(s));
  if (!tilganger.length) return { error: "Velg minst én ting nøkkelen kan gjøre." };
  const key = newKeyValue();
  const [row] = await getDb()
    .insert(schema.apiNokler)
    .values({ navn: input.navn, hash: hashKey(key), prefiks: keyPrefix(key), tilganger, lagetAv: input.lagetAv.trim().toLowerCase() })
    .returning({ id: schema.apiNokler.id });
  return { id: row.id, key, tilganger };
}

export async function listKeys(): Promise<ApiKey[]> {
  return getDb().select().from(schema.apiNokler).orderBy(desc(schema.apiNokler.createdAt));
}

export async function revokeKey(id: string): Promise<void> {
  await getDb()
    .update(schema.apiNokler)
    .set({ trukketAt: new Date() })
    .where(and(eq(schema.apiNokler.id, id), isNull(schema.apiNokler.trukketAt)));
}

export interface KeyCaller {
  key: Pick<ApiKey, "id" | "navn" | "lagetAv">;
  /** What the key may do now */
  scopes: Scope[];
  health: boolean;
  /** Written in created_by / cancelled_by on what it does («agent:Claude på kontoret») */
  actor: string;
}

/** Only write «last used» when it is older than this, so every call is not a write */
const TOUCH_MS = 5 * 60_000;

/**
 * The key in «Authorization: Bearer tuli_…» at this business, with what it may do now: what it was given,
 * less what its maker no longer has (removed under Tilganger, or a role with fewer areas) and functions
 * that are off. A key that has been taken back, or whose maker has no access any more, does not work.
 */
export async function authenticateKey(authorization: string | null): Promise<KeyCaller | { error: string }> {
  const value = bearerKey(authorization);
  if (!value) return { error: "Mangler nøkkel. Send «Authorization: Bearer tuli_…»." };
  const [row] = await getDb()
    .select()
    .from(schema.apiNokler)
    .where(and(eq(schema.apiNokler.hash, hashKey(value)), isNull(schema.apiNokler.trukketAt)));
  if (!row) return { error: "Ukjent eller tilbaketrukket nøkkel." };
  const ctx = await scopeContextFor(row.lagetAv);
  if (!ctx) return { error: "Den som laget nøkkelen, har ikke lenger tilgang til bedriften." };
  if (!row.sistBrukt || Date.now() - row.sistBrukt.getTime() > TOUCH_MS) {
    await getDb().update(schema.apiNokler).set({ sistBrukt: new Date() }).where(eq(schema.apiNokler.id, row.id));
  }
  return {
    key: { id: row.id, navn: row.navn, lagetAv: row.lagetAv },
    scopes: effectiveScopes(row.tilganger, ctx),
    health: ctx.health,
    actor: `agent:${row.navn}`,
  };
}
