import { describe, expect, it } from "vitest";
import { serviceFormFor, wordIndustry, wordsFor } from "./words";

describe("words per industry", () => {
  it("keeps the clinic's words for those set up by Tuli and clinics", () => {
    expect(wordIndustry({ schema: { type: "MedicalClinic" } })).toBe("klinikk");
    expect(wordIndustry({})).toBe("klinikk");
    expect(wordsFor({ industry: "klinikk" }).staffPlural).toBe("behandlere");
    expect(wordsFor({ industry: "klinikk" }).health).toBe(true);
  });

  it("gives a salon, a shop and the rest their own", () => {
    expect(wordsFor({ industry: "salong" })).toMatchObject({ place: "salongen", staffPlural: "ansatte", Services: "Tjenester", health: false, resourceExample: "Stol 1" });
    expect(wordIndustry({ schema: { type: "Store" } })).toBe("butikk");
    expect(wordsFor({ industry: "annet" }).atPlace).toBe("hos oss");
  });

  it("gives the trades their own place and examples, inside their group (simulering 2026-11-29)", () => {
    const pt = wordsFor({ industry: "salong", trade: "personlig-trener" });
    expect(pt).toMatchObject({ place: "studioet", titleExample: "Personlig trener", resourceTypeExample: "Treningssal", Services: "Tjenester", staff: "ansatt" });
    expect(wordsFor({ industry: "salong", trade: "tatovering" }).titleExample).toBe("Tatovør");
    expect(wordsFor({ industry: "annet", trade: "fotograf" }).titleExample).toBe("Fotograf");
    expect(wordsFor({ industry: "salong", trade: "frisor" })).toMatchObject({ place: "salongen", titleExample: "Frisør", resourceTypeExample: "Frisørstol" });
    // A clinic trade keeps the clinic's words for the rest, and its health warning
    expect(wordsFor({ industry: "klinikk", trade: "tannlege" })).toMatchObject({ staff: "behandler", health: true, resourceTypeExample: "Tannlegestol" });
  });

  it("keeps the group's words when the trade is not of that group", () => {
    expect(wordsFor({ industry: "klinikk", trade: "barberer" }).place).toBe("klinikken");
    expect(wordsFor({ industry: "salong", trade: "ukjent" }).place).toBe("salongen");
  });

  it("shows the clinic's service fields only to clinics, and keeps the form of those set up by Tuli (V3)", () => {
    // No industry stored: the form as it was
    for (const settings of [{ schema: { type: "MedicalClinic" } }, { schema: { type: "Store" } }, {}] as const) {
      expect(serviceFormFor(settings)).toMatchObject({ clinicFields: true, categoryExample: "Klipp", noteExample: "Nye kunder: resept 400 kr (gjelder i 1 år)." });
      expect(serviceFormFor(settings).sectionTitles).toContain("Før behandling");
    }
    const kiro = serviceFormFor({ industry: "klinikk", trade: "kiropraktor" });
    expect(kiro).toMatchObject({ clinicFields: true, categoryExample: "Konsultasjon" });
    expect(kiro.noteExample).not.toContain("resept");
    const barber = serviceFormFor({ industry: "salong", trade: "barberer" });
    expect(barber).toMatchObject({ clinicFields: false, categoryExample: "Skjegg" });
    expect(barber.sectionTitles).not.toContain("Før behandling");
    expect(serviceFormFor({ industry: "salong" }).categoryExample).toBe("Klipp");
  });

  it("gives the clinic trades their own examples, not the skin clinic's lasers (V11)", () => {
    for (const trade of ["fysioterapeut", "kiropraktor", "tannlege", "helseklinikk"]) {
      const w = wordsFor({ industry: "klinikk", trade });
      expect(w.resourceNote).not.toMatch(/laser/i);
      expect(w.resourceExample).not.toMatch(/laser/i);
    }
    expect(wordsFor({ industry: "klinikk", trade: "hudklinikk" }).resourceTypeExample).toBe("Laser");
  });

  it("gives course examples by trade, not pottery (V14)", () => {
    expect(wordsFor({ industry: "annet", trade: "yoga" }).courseExample).toBe("Yin yoga for nybegynnere");
    expect(wordsFor({ industry: "annet", trade: "kurs" }).courseExample).toBe("Kurs for nybegynnere");
  });
});
