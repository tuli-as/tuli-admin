import { describe, expect, it } from "vitest";
import { SELF_SERVE_MODULES } from "./industry";
import { startSettings, TRADE_GROUPS, tradeModules, tradeOf, TRADES } from "./trades";

describe("trades", () => {
  it("has each trade once, in a group that is shown", () => {
    expect(new Set(TRADES.map((t) => t.id)).size).toBe(TRADES.length);
    for (const t of TRADES) expect(TRADE_GROUPS).toContain(t.group);
  });

  it("switches on only what a business may switch on itself, and always its own pages", () => {
    for (const t of TRADES) {
      const on = Object.keys(tradeModules(t));
      for (const m of on) expect(SELF_SERVE_MODULES as readonly string[]).toContain(m);
      expect(on).toContain("pages");
    }
  });

  it("keeps booking and the price list together", () => {
    for (const t of TRADES) if (tradeModules(t).booking) expect(tradeModules(t).treatments).toBe(true);
  });

  it("resolves the five industries from sign-ups before the trades", () => {
    for (const id of ["klinikk", "salong", "butikk", "nettbutikk", "annet"]) expect(tradeOf(id)?.industry).toBe(id);
    expect(tradeOf("finnes-ikke")).toBeNull();
  });

  it("gives a clinic the clinic's words and a salon the salon's", () => {
    expect(tradeOf("tannlege")?.industry).toBe("klinikk");
    expect(tradeOf("frisor")?.industry).toBe("salong");
    // Not health personnel: no journal offered
    expect(tradeOf("massasje")?.industry).toBe("salong");
  });

  it("starts the website with the trade's own line and the city", () => {
    const s = startSettings({ siteUrl: "https://t.tuli.no", companyName: "Tann AS", orgNumber: "", address: "Storgata 1, 0155 Oslo", email: "e@t.no", chosen: "tannlege" });
    expect(s.trade).toBe("tannlege");
    expect(s.industry).toBe("klinikk");
    expect(s.content?.hero?.text).toBe("Tannlege i Oslo. Bestill time på nett.");
    // A trade without a line of its own keeps the industry's
    expect(startSettings({ siteUrl: "https://f.tuli.no", companyName: "F", orgNumber: "", address: "", email: "e@f.no", chosen: "frisor" }).content?.hero?.text).toContain("Bestill time");
    // An unknown choice becomes «annet», never an error when the business is made
    expect(startSettings({ siteUrl: "https://x.tuli.no", companyName: "X", orgNumber: "", address: "", email: "e@x.no", chosen: "ukjent" }).industry).toBe("annet");
  });
});
