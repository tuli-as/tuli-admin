// A path on this site to send someone back to after a login, never another address (sikkerhetsgjennomgangen
// 2026-12-16). Checking the text was not enough: browsers read «/\evil.com» and «/<tab>/evil.com» as «//evil.com».
// Parsed the way a browser does it instead, and kept only when it stays on the same site.

const BASE = "https://samme-side.invalid";

export function localPath(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith("/")) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
