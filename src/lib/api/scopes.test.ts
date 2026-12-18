import { describe, expect, it } from "vitest";
import { availableFor, effectiveScopes, grantableScopes, isHealthBusiness, type Gated } from "./scopes";
import { areasFor } from "@/lib/auth/roles";

const booking = { booking: true } as const;
const all = { booking: true, shop: true, giftCards: true } as const;

describe("isHealthBusiness", () => {
  it("a trade in the Helse group is health", () => {
    expect(isHealthBusiness({ settings: { trade: "fysioterapeut" }, modules: {} })).toBe(true);
    expect(isHealthBusiness({ settings: { trade: "tannlege" }, modules: {} })).toBe(true);
  });
  it("the clinic industry is health too", () => {
    expect(isHealthBusiness({ settings: { industry: "klinikk" }, modules: {} })).toBe(true);
  });
  it("a hairdresser or a shop is not", () => {
    expect(isHealthBusiness({ settings: { trade: "frisor", industry: "salong" }, modules: booking })).toBe(false);
    expect(isHealthBusiness({ settings: { trade: "butikk" }, modules: { shop: true } })).toBe(false);
    expect(isHealthBusiness({ settings: {}, modules: {} })).toBe(false);
  });
});

describe("grantableScopes", () => {
  it("an owner can give everything that is on", () => {
    expect(grantableScopes({ areas: areasFor("eier"), modules: all, health: false })).toEqual(["timer:les", "timer:endre", "salg:les", "kunder:les"]);
  });
  it("never more than the maker's own areas", () => {
    // Ansatt: salg, kasse, timer; not kunder
    expect(grantableScopes({ areas: areasFor("ansatt"), modules: all, health: false })).toEqual(["timer:les", "timer:endre", "salg:les"]);
    // Regnskap: only statistikk, so nothing
    expect(grantableScopes({ areas: areasFor("regnskap"), modules: all, health: false })).toEqual([]);
  });
  it("only for functions that are on", () => {
    expect(grantableScopes({ areas: areasFor("eier"), modules: {}, health: false })).toEqual(["kunder:les"]);
    expect(grantableScopes({ areas: areasFor("eier"), modules: { giftCards: true }, health: false })).toEqual(["salg:les", "kunder:les"]);
  });
  it("no customer lookup at a health business", () => {
    expect(grantableScopes({ areas: areasFor("eier"), modules: booking, health: true })).toEqual(["timer:les", "timer:endre"]);
  });
});

describe("effectiveScopes", () => {
  it("drops what the maker no longer has and unknown values", () => {
    const given = ["timer:les", "timer:endre", "kunder:les", "journal:les", "kasse"];
    expect(effectiveScopes(given, { areas: areasFor("eier"), modules: all, health: false })).toEqual(["timer:les", "timer:endre", "kunder:les"]);
    expect(effectiveScopes(given, { areas: areasFor("ansatt"), modules: all, health: false })).toEqual(["timer:les", "timer:endre"]);
    expect(effectiveScopes(given, { areas: [], modules: all, health: false })).toEqual([]);
  });
  it("drops booking when the function is switched off", () => {
    expect(effectiveScopes(["timer:les", "kunder:les"], { areas: areasFor("eier"), modules: {}, health: false })).toEqual(["kunder:les"]);
  });
});

describe("availableFor", () => {
  const ops: (Gated & { name: string })[] = [
    { name: "bedriften", scope: null },
    { name: "tjenester", scope: "timer:les", modules: ["booking"] },
    { name: "bestill_time", scope: "timer:endre", modules: ["booking"] },
    { name: "ordrer_for_dag", scope: "salg:les", modules: ["shop"] },
    { name: "gavekort_saldo", scope: "salg:les", modules: ["giftCards"] },
    { name: "finn_kunde", scope: "kunder:les", notInHealth: true },
  ];
  const names = (list: { name: string }[]) => list.map((o) => o.name);

  it("every key gets bedriften", () => {
    expect(names(availableFor(ops, [], { modules: all, health: false }))).toEqual(["bedriften"]);
  });
  it("a reading key gets no changes", () => {
    expect(names(availableFor(ops, ["timer:les"], { modules: all, health: false }))).toEqual(["bedriften", "tjenester"]);
  });
  it("only tools for functions that are on", () => {
    expect(names(availableFor(ops, ["salg:les"], { modules: { giftCards: true }, health: false }))).toEqual(["bedriften", "gavekort_saldo"]);
  });
  it("no customer lookup at a health business, even with the permission", () => {
    expect(names(availableFor(ops, ["kunder:les"], { modules: all, health: true }))).toEqual(["bedriften"]);
    expect(names(availableFor(ops, ["kunder:les"], { modules: all, health: false }))).toEqual(["bedriften", "finn_kunde"]);
  });
});
