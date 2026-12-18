import { createHash, randomBytes } from "node:crypto";

// The keys for AI assistants and the API: «tuli_» and 32 random characters (192 bits), so they are seen as
// Tuli's in a config file or a secret scanner. Only the SHA-256 is stored (src/lib/api/keys.ts). Pure code.

const PREFIX = "tuli_";
const PATTERN = /^tuli_[A-Za-z0-9_-]{32}$/;

export function newKeyValue(): string {
  return `${PREFIX}${randomBytes(24).toString("base64url")}`;
}

export const looksLikeKey = (value: string) => PATTERN.test(value);

/** SHA-256, hex. A key has 192 random bits, so a plain hash is enough (no salt or slow hash needed) */
export const hashKey = (value: string) => createHash("sha256").update(value).digest("hex");

/** The start shown in the admin list («tuli_Ab3d…»), never enough to use */
export const keyPrefix = (value: string) => value.slice(0, PREFIX.length + 4);

/** The key from «Authorization: Bearer tuli_…», or null */
export function bearerKey(header: string | null): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec((header ?? "").trim());
  return match && looksLikeKey(match[1]) ? match[1] : null;
}
