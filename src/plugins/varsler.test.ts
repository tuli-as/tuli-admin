import { describe, expect, it, vi } from "vitest";
import type { TenantModules } from "@/lib/tenant/types";

// Fase 3 i docs/plugins.md: varseltypene i Tuli-appen (rekkefølgen, området, kanalen og hvem som også får dem i
// driftspanelet) og varslene i admin skal være nøyaktig som før de ble lest fra pluginene. Testen ble skrevet og
// kjørt mot den gamle koden (src/lib/push/kinds.ts og src/lib/varsler/admin.ts før endringen).

vi.mock("server-only", () => ({}));
const at = new Date("2026-12-09T10:00:00.000Z");
const row = { id: 1, name: "Ola", totalOre: 45000, paidAt: at, amountOre: 50000, buyerName: "Kari", courseId: 4, courseTitle: "Yoga", customerName: "Per", serviceName: "Klipp", startsAt: at, createdAt: at, cancelledAt: at };
const queries: string[] = [];
const builder = (): unknown =>
  new Proxy(
    {},
    {
      get: (_, key) => (key === "then" ? (ok: (rows: unknown[]) => void) => ok([row]) : () => builder()),
    }
  );
vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => {
      queries.push("select");
      return builder();
    },
    execute: async () => ({ rows: [] }),
  }),
  schema: new Proxy({}, { get: () => new Proxy({}, { get: (_, k) => String(k) }) }),
}));
vi.mock("@/lib/settings", () => ({ getSetting: async () => null, setSetting: async () => {} }));
vi.mock("@/lib/tenant/context", () => ({ getTenant: async () => ({ createdAt: new Date("2030-01-01") }) }));
vi.mock("@/lib/admin/customers", () => ({ teamEmails: async () => [], notTeam: () => "" }));

const { ADMIN_PUSH_KINDS, ADMIN_KIND_IDS, driftKindOf, kindsForModules, areaOfKind, channelOfKind } = await import("@/lib/push/kinds");
const { adminVarsler } = await import("@/lib/varsler/admin");

describe("varseltypene i appen", () => {
  it("samme liste, i samme rekkefølge", () => {
    expect(ADMIN_PUSH_KINDS.map((k) => ({ ...k }))).toEqual([
      { id: "ordre", label: "Nye ordrer", area: "salg", module: "shop", channel: "salg" },
      { id: "gavekort", label: "Gavekort solgt", area: "salg", module: "giftCards", channel: "salg" },
      { id: "ikke-sendt", label: "Ordrer som ikke er sendt etter et døgn", area: "salg", module: "shop", channel: "salg" },
      { id: "lager", label: "Lite igjen og utsolgt", area: "salg", module: "shop", channel: "salg" },
      { id: "gavekort-utloper", label: "Gavekort som snart går ut", area: "salg", module: "giftCards", channel: "salg" },
      { id: "time", label: "Nye timer", area: "timer", module: "booking", channel: "timer" },
      { id: "avbestilling", label: "Avbestilte timer", area: "timer", module: "booking", channel: "timer" },
      { id: "morgen", label: "Morgenoversikt: dagens timer", area: "timer", module: "booking", channel: "rapporter" },
      { id: "kurs", label: "Påmeldinger til kurs", area: "timer", module: "courses", channel: "timer" },
      { id: "kunde", label: "Nye kunder og medlemmer", area: "kunder", module: null, channel: "kunder" },
      { id: "kveld", label: "Kveldsrapport: salg og besøk i dag", area: "statistikk", module: null, channel: "rapporter" },
      { id: "uke", label: "Ukesrapport på mandager", area: "statistikk", module: null, channel: "rapporter" },
      { id: "maned", label: "Månedsrapport", area: "statistikk", module: null, channel: "rapporter" },
      { id: "rekord", label: "Rekorddager", area: "statistikk", module: null, channel: "rapporter" },
    ]);
    expect(ADMIN_KIND_IDS).toEqual(ADMIN_PUSH_KINDS.map((k) => k.id));
  });
  it("området, kanalen og driftspanelet", () => {
    const ids = ADMIN_PUSH_KINDS.map((k) => k.id);
    expect(Object.fromEntries(ids.map((id) => [id, [areaOfKind(id), channelOfKind(id), driftKindOf(id)]]))).toEqual({
      ordre: ["salg", "salg", "bedrift-salg"],
      gavekort: ["salg", "salg", "bedrift-salg"],
      "ikke-sendt": ["salg", "salg", null],
      lager: ["salg", "salg", null],
      "gavekort-utloper": ["salg", "salg", null],
      time: ["timer", "timer", "bedrift-bestilling"],
      avbestilling: ["timer", "timer", null],
      morgen: ["timer", "rapporter", null],
      kurs: ["timer", "timer", "bedrift-bestilling"],
      kunde: ["kunder", "kunder", "bedrift-kunde"],
      kveld: ["statistikk", "rapporter", null],
      uke: ["statistikk", "rapporter", null],
      maned: ["statistikk", "rapporter", null],
      rekord: ["statistikk", "rapporter", null],
    });
  });
  it("bare typene til funksjonene som er på", () => {
    const ids = (m: TenantModules) => kindsForModules(m).map((k) => k.id);
    expect(ids({})).toEqual(["kunde", "kveld", "uke", "maned", "rekord"]);
    expect(ids({ booking: true, giftCards: true })).toEqual(["gavekort", "gavekort-utloper", "time", "avbestilling", "morgen", "kunde", "kveld", "uke", "maned", "rekord"]);
    expect(ids({ shop: true, courses: true, club: true })).toEqual(["ordre", "ikke-sendt", "lager", "kurs", "kunde", "kveld", "uke", "maned", "rekord"]);
  });
});

describe("varslene i admin", () => {
  const list = async (m: TenantModules) => {
    queries.length = 0;
    const v = await adminVarsler("eier@bedrift.no", m);
    return { items: v.items.map((x) => [x.id, x.kind, x.title, x.text, x.at, x.href]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), queries: queries.length };
  };
  it("ingenting uten funksjoner", async () => {
    expect(await list({})).toEqual({ items: [], queries: 0 });
  });
  it("ordrer, gavekort, timer og kurs fra funksjonene som er på", async () => {
    expect(await list({ shop: true, giftCards: true, booking: true, courses: true })).toEqual({
      items: [
        ["avbestilt-1", "time", "Avbestilt: Klipp", "Per · ons. 9. des., 11:00 · tiden er ledig igjen", "2026-12-09T10:00:00.000Z", "/admin/booking/time/1"],
        ["gavekort-1", "gavekort", "Gavekort solgt", "500\u00a0kr · Kari", "2026-12-09T10:00:00.000Z", "/admin/gavekort/1"],
        ["kurs-1", "kurs", "Ny påmelding: Yoga", "Per", "2026-12-09T10:00:00.000Z", "/admin/kurs/4"],
        ["ordre-1", "ordre", "Ny ordre #1", "Ola · 450\u00a0kr", "2026-12-09T10:00:00.000Z", "/admin/ordrer/1"],
        ["time-1", "time", "Ny time: Klipp", "Per · ons. 9. des., 11:00", "2026-12-09T10:00:00.000Z", "/admin/booking/time/1"],
      ],
      queries: 5,
    });
  });
  it("bare timer hos en frisør uten nettbutikk", async () => {
    expect((await list({ booking: true, club: true })).items.map((x) => x[0])).toEqual(["avbestilt-1", "time-1"]);
  });
});
