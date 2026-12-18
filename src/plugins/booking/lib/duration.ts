// Lengths written as text in a price list, read as minutes. Pure, so it can be tested.

/**
 * "15–30 min" → 15, "1,5 timer" → 90, "15 min–1,5 timer" → 15, "60 minutter" → 60, "1 t 30 min" → 90: a
 * starting point for a new service (simulering 2026-12-01: «60 minutter» and «1 t 30 min» became 30 minutes)
 */
export function firstDuration(text: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:[–-]\s*\d+(?:[.,]\d+)?\s*)?(minutter|minutt|minutes|min|timer|time|hours|hour|t|h)\b(?:\s*(?:og\s*)?(\d{1,2})\s*(?:minutter|minutt|min|m)\b)?/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  if (m[2].toLowerCase().startsWith("min")) return Math.round(n);
  return Math.round(n * 60) + (m[3] ? Number(m[3]) : 0);
}
