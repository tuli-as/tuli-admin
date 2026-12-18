import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { tenantSecrets } from "@/db/platform-schema";
import { memo } from "./memo";
import { platformDb } from "./registry";

// Keys per business, stored encrypted in the register (tenant_secrets) with AES-256-GCM.
// PLATFORM_SECRET_KEY is 32 random bytes in base64 (`openssl rand -base64 32`), set in Vercel and
// in the local .env.local; without it nothing can be read. Values are never logged or returned
// to the browser. There is deliberately no fallback to process.env: a business that has no key
// of its own must not get another business's.

const IV_BYTES = 12;
const TAG_BYTES = 16;

function masterKey(): Buffer {
  const raw = process.env.PLATFORM_SECRET_KEY;
  if (!raw) throw new Error("PLATFORM_SECRET_KEY is not set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("PLATFORM_SECRET_KEY must be 32 bytes (base64)");
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decryptSecret(stored: string): string {
  const buf = Buffer.from(stored, "base64");
  const iv = buf.subarray(0, IV_BYTES);
  const tag = buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

// Same cache as the register: a changed key shows within about a minute, and if the register does
// not answer, the keys from the last lookup are used
const cache = memo<Map<string, string>>("keys", { freshMs: 60_000, staleMs: 60 * 60_000 });

/** All keys of one business, decrypted */
function secretsFor(tenantId: string): Promise<Map<string, string>> {
  return cache.get(tenantId, async () => {
    const rows = await platformDb()
      .select({ key: tenantSecrets.key, value: tenantSecrets.value })
      .from(tenantSecrets)
      .where(eq(tenantSecrets.tenantId, tenantId));
    return new Map(rows.map((r) => [r.key, decryptSecret(r.value)]));
  });
}

/** One key of a business, or null when it has none */
export async function getSecret(tenantId: string, key: string): Promise<string | null> {
  return (await secretsFor(tenantId)).get(key) ?? null;
}

export async function setSecret(tenantId: string, key: string, value: string): Promise<void> {
  const encrypted = encryptSecret(value);
  await platformDb()
    .insert(tenantSecrets)
    .values({ tenantId, key, value: encrypted })
    .onConflictDoUpdate({ target: [tenantSecrets.tenantId, tenantSecrets.key], set: { value: encrypted, updatedAt: sql`now()` } });
  cache.delete(tenantId);
}

export async function deleteSecret(tenantId: string, key: string): Promise<void> {
  await platformDb()
    .delete(tenantSecrets)
    .where(and(eq(tenantSecrets.tenantId, tenantId), eq(tenantSecrets.key, key)));
  cache.delete(tenantId);
}

/** Names of the keys a business has (never the values) */
export async function secretKeys(tenantId: string): Promise<string[]> {
  const rows = await platformDb()
    .select({ key: tenantSecrets.key })
    .from(tenantSecrets)
    .where(eq(tenantSecrets.tenantId, tenantId))
    .orderBy(asc(tenantSecrets.key));
  return rows.map((r) => r.key);
}
