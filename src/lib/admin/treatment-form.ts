import type { Treatment } from "@/lib/treatment-types";
import type { TreatmentFormValues } from "@/app/admin/(beskyttet)/behandlinger/TreatmentForm";

export function treatmentToForm(t: Treatment, categorySlug: string): TreatmentFormValues {
  const d = t.detail;
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    categorySlug,
    description: t.description,
    duration: t.duration ?? d?.facts.duration ?? "",
    note: t.note ?? "",
    image: t.image ?? "",
    published: t.published ?? true,
    prices: t.prices.map((g) => ({
      title: g.title ?? "",
      items: g.items.map((i) => ({ label: i.label, price: String(i.price), from: Boolean(i.from), suffix: i.suffix ?? "" })),
    })),
    lead: d?.lead ?? "",
    anesthesia: d?.facts.anesthesia ?? "",
    sessions: d?.facts.sessions ?? "",
    downtime: d?.facts.downtime ?? "",
    benefits: (d?.benefits ?? []).join("\n"),
    suitableFor: d?.suitableFor ?? "",
    sections: (d?.sections ?? []).map((s) => ({ title: s.title, text: s.paragraphs.join("\n\n"), bullets: (s.bullets ?? []).join("\n") })),
  };
}

export function emptyTreatment(categorySlug = ""): TreatmentFormValues {
  return {
    name: "",
    categorySlug,
    description: "",
    duration: "",
    note: "",
    image: "",
    published: true,
    prices: [],
    lead: "",
    anesthesia: "",
    sessions: "",
    downtime: "",
    benefits: "",
    suitableFor: "",
    sections: [
      { title: "Før behandling", text: "", bullets: "" },
      { title: "Etter behandling", text: "", bullets: "" },
    ],
  };
}
