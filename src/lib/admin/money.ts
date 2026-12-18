// Kroner ↔ øre for admin forms. Accepts "1190", "1 190", "371,25" and "371.25".

export function parseKronerToOre(input: string): number | null {
  const cleaned = input.replace(/\s|kr/gi, "").replace(",", ".");
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
}

export function oreToKronerInput(ore: number | null | undefined): string {
  if (ore == null) return "";
  return ore % 100 === 0 ? String(ore / 100) : (ore / 100).toFixed(2).replace(".", ",");
}
