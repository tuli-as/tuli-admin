import { describe, expect, it } from "vitest";
import { cleanCopy, textChanges, withTexts } from "./copy-rules";
import { PLUGIN_TEXTS } from "@/plugins/site";
import { COPY_DEFAULTS } from "./copy-keys";

const on = { giftCards: true, club: true, treatments: true };

describe("tekstene bedriften skriver selv", () => {
  it("lagrer bare det som er endret, og et tomt felt går tilbake til standardteksten", () => {
    expect(cleanCopy({ "gavekort.tittel": "  Gi bort  en  god dag ", "gavekort.bruk": "" }, on)).toEqual({ set: { "gavekort.tittel": "Gi bort en god dag" }, remove: ["gavekort.bruk"] });
  });

  it("beholder linjene i felt med flere linjer", () => {
    expect(cleanCopy({ "behandlinger.notater": "Første avsnitt.\r\n\r\nAndre, med [lenke](/kontakt).\n" }, on)).toEqual({ set: { "behandlinger.notater": "Første avsnitt.\n\nAndre, med [lenke](/kontakt)." }, remove: [] });
  });

  it("tar ikke imot tekster fra funksjoner som er av, eller tekster som ikke er i skjemaet", () => {
    expect(cleanCopy({ "kundeklubb.intro": "Hei" }, { giftCards: true })).toBe("Denne teksten kan ikke endres her.");
    expect(cleanCopy({ "samtykke.tekst": "Vi bruker alt" }, on)).toBe("Denne teksten kan ikke endres her.");
    expect(cleanCopy({ "gavekort.tittel": 3 }, on)).toBe("Denne teksten kan ikke endres her.");
    expect(cleanCopy(null, on)).toBe("Ingen endringer.");
  });

  it("tar bare bilder herfra eller fra en sti på siden", () => {
    expect(cleanCopy({ "gavekort.bilde": "https://bilder.example/a.jpg" }, on)).toEqual({ set: { "gavekort.bilde": "https://bilder.example/a.jpg" }, remove: [] });
    expect(cleanCopy({ "gavekort.bilde": "javascript:alert(1)" }, on)).toBe("Bildet må være lastet opp her eller hentet fra Unsplash.");
    expect(cleanCopy({ "gavekort.bilde": "//ond.no/a.jpg" }, on)).toBe("Bildet må være lastet opp her eller hentet fra Unsplash.");
    expect(cleanCopy({ "gavekort.bilde": "" }, on)).toEqual({ set: {}, remove: ["gavekort.bilde"] });
  });

  it("korter ned lange tekster", () => {
    const r = cleanCopy({ "gavekort.tittel": "a".repeat(500), "kundeklubb.vilkar": "b".repeat(3000) }, on);
    expect(typeof r === "object" && [r.set["gavekort.tittel"].length, r.set["kundeklubb.vilkar"].length]).toEqual([300, 2000]);
  });

  it("hvert felt i skjemaet er en tekst som finnes, og står bare én gang", () => {
    const keys = PLUGIN_TEXTS.flatMap((p) => p.fields.map((f) => f.key));
    expect(keys.every((k) => k in COPY_DEFAULTS)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
    expect(PLUGIN_TEXTS.map((p) => p.module).sort()).toEqual(["club", "giftCards", "treatments"]);
  });

  it("i et utkast hoppes tekster fra funksjoner som er slått av siden, over", () => {
    expect(cleanCopy({ "kundeklubb.intro": "Hei", "gavekort.tittel": "Gi bort" }, { giftCards: true }, { skipOthers: true })).toEqual({ set: { "gavekort.tittel": "Gi bort" }, remove: [] });
  });
});

describe("tekstene i utkastet", () => {
  it("deles i det som settes og det som går tilbake til standardteksten", () => {
    expect(textChanges({ "gavekort.tittel": "Gi bort", "gavekort.bruk": "" })).toEqual({ set: { "gavekort.tittel": "Gi bort" }, remove: ["gavekort.bruk"] });
  });

  it("legges over bedriftens egne tekster uten å røre de andre", () => {
    const copy = { "gavekort.tittel": "Gammel", "gavekort.bruk": "Bruk", "samtykke.tekst": "Vår egen" };
    expect(withTexts(copy, { "gavekort.tittel": "Ny", "gavekort.bruk": "" })).toEqual({ "gavekort.tittel": "Ny", "samtykke.tekst": "Vår egen" });
    expect(copy["gavekort.tittel"]).toBe("Gammel");
    expect(withTexts(undefined, { "gavekort.tittel": "Ny" })).toEqual({ "gavekort.tittel": "Ny" });
  });
});
