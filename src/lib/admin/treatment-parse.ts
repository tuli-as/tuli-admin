// Turns the treatment form's fields into stored data. Kept free of Next.js imports so it can be
// tested on its own (see the admin treatment form).
import type { PriceGroup, TreatmentDetail, TreatmentSection } from "@/lib/treatment-types";

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

/** The price editor sends JSON; keep only well-formed rows */
export function parsePrices(raw: string): PriceGroup[] | string {
  let data: unknown;
  try {
    data = JSON.parse(raw || "[]");
  } catch {
    return "Prislisten kunne ikke leses.";
  }
  if (!Array.isArray(data)) return "Prislisten kunne ikke leses.";
  const groups: PriceGroup[] = [];
  for (const g of data as { title?: string; items?: { label?: string; price?: string | number; from?: boolean; suffix?: string }[] }[]) {
    const items = [];
    for (const item of g.items ?? []) {
      const label = String(item.label ?? "").trim().slice(0, 120);
      const priceText = String(item.price ?? "").replace(/\s|kr/gi, "").replace(",", ".");
      if (!label && !priceText) continue; // empty row
      const price = Number(priceText);
      if (!label) return "Hver pris trenger en tekst, f.eks. «1 område».";
      if (!priceText || !Number.isFinite(price) || price < 0) return `Prisen for «${label}» må være et tall.`;
      items.push({
        label,
        price: Math.round(price),
        ...(item.from ? { from: true } : {}),
        ...(String(item.suffix ?? "").trim() ? { suffix: String(item.suffix).trim().slice(0, 40) } : {}),
      });
    }
    if (items.length) groups.push({ ...(String(g.title ?? "").trim() ? { title: String(g.title).trim().slice(0, 120) } : {}), items });
  }
  return groups;
}

const lines = (value: string) =>
  value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Page content from the form: sections as title + text (blank line = new paragraph) + bullet lines */
export function parseDetail(formData: FormData, sectionsJson: string, duration: string): TreatmentDetail | null | string {
  let rawSections: { title?: string; text?: string; bullets?: string }[];
  try {
    rawSections = JSON.parse(sectionsJson || "[]");
  } catch {
    return "Innholdet kunne ikke leses.";
  }
  const sections: TreatmentSection[] = [];
  for (const s of rawSections) {
    const title = String(s.title ?? "").trim().slice(0, 120);
    const paragraphs = String(s.text ?? "")
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean);
    const bullets = lines(String(s.bullets ?? ""));
    if (!title && !paragraphs.length && !bullets.length) continue;
    if (!title) return "Hver seksjon trenger en overskrift.";
    sections.push({ title, paragraphs, ...(bullets.length ? { bullets } : {}) });
  }
  const detail: TreatmentDetail = {
    lead: text(formData, "lead", 600),
    facts: {
      ...(duration ? { duration } : {}),
      ...(text(formData, "anesthesia", 200) ? { anesthesia: text(formData, "anesthesia", 200) } : {}),
      ...(text(formData, "sessions", 200) ? { sessions: text(formData, "sessions", 200) } : {}),
      ...(text(formData, "downtime", 200) ? { downtime: text(formData, "downtime", 200) } : {}),
    },
    ...(lines(text(formData, "benefits", 2000)).length ? { benefits: lines(text(formData, "benefits", 2000)) } : {}),
    ...(text(formData, "suitableFor", 400) ? { suitableFor: text(formData, "suitableFor", 400) } : {}),
    sections,
  };
  const empty = !detail.lead && !detail.benefits && !detail.suitableFor && !sections.length && Object.keys(detail.facts).length <= 1;
  return empty ? null : detail;
}
