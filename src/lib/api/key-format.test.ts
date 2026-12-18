import { describe, expect, it } from "vitest";
import { bearerKey, hashKey, keyPrefix, looksLikeKey, newKeyValue } from "./key-format";

describe("keys", () => {
  it("new keys have the Tuli form and differ", () => {
    const a = newKeyValue();
    const b = newKeyValue();
    expect(looksLikeKey(a)).toBe(true);
    expect(a).toMatch(/^tuli_[A-Za-z0-9_-]{32}$/);
    expect(a).not.toBe(b);
  });
  it("the hash is SHA-256 hex and stable, and never the key", () => {
    const key = newKeyValue();
    expect(hashKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashKey(key)).toBe(hashKey(key));
    expect(hashKey(key)).not.toContain(key.slice(5));
  });
  it("the prefix is too short to use", () => {
    const key = newKeyValue();
    expect(keyPrefix(key)).toBe(key.slice(0, 9));
    expect(looksLikeKey(keyPrefix(key))).toBe(false);
  });
  it("reads only a Bearer key of the right form", () => {
    const key = newKeyValue();
    expect(bearerKey(`Bearer ${key}`)).toBe(key);
    expect(bearerKey(`bearer ${key}`)).toBe(key);
    expect(bearerKey(key)).toBeNull();
    expect(bearerKey("Bearer tuli_short")).toBeNull();
    expect(bearerKey(`Basic ${key}`)).toBeNull();
    expect(bearerKey(null)).toBeNull();
    expect(bearerKey(`Bearer ${key} extra`)).toBeNull();
  });
});
