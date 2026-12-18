import { describe, expect, it, vi } from "vitest";

// Fase 5 i docs/plugins.md: en plugins egne migreringer kjøres bare for bedrifter som har den på. Ingen plugin
// har egne migreringer ennå, så testen later som kurs og gavekort har det.
vi.mock("@/plugins/registry", async (original) => ({
  ...(await original<typeof import("@/plugins/registry")>()),
  MIGRATING_PLUGINS: ["courses", "giftCards"],
}));

const { pluginMigrations, pluginSlug, pluginsToMigrate } = await import("./migrate");

describe("migreringer per plugin", () => {
  it("gir hver plugin sitt prefiks og sin egen teller", () => {
    expect(pluginSlug("booking")).toBe("booking");
    expect(pluginSlug("giftCards")).toBe("gift_cards");
    expect(pluginMigrations("giftCards")).toEqual({ folder: "./src/plugins/giftCards/drizzle", table: "__drizzle_migrations_gift_cards" });
  });

  it("tar bare med pluginene som er på", () => {
    expect(pluginsToMigrate({})).toEqual([]);
    expect(pluginsToMigrate({ courses: true })).toEqual(["courses"]);
    expect(pluginsToMigrate({ courses: true, giftCards: true, shop: true })).toEqual(["courses", "giftCards"]);
    expect(pluginsToMigrate({ courses: false, giftCards: true })).toEqual(["giftCards"]);
  });

  it("tar bare med dem som slås på nå (only)", () => {
    expect(pluginsToMigrate({ courses: true, giftCards: true }, ["giftCards"])).toEqual(["giftCards"]);
    expect(pluginsToMigrate({ courses: true }, [])).toEqual([]);
  });
});
