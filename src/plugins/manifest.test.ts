import { describe, expect, it } from "vitest";
import { PLUGIN_ROUTES, PLUGINS } from "./registry";

describe("manifestene", () => {
  const ids = PLUGINS.map((p) => p.id);
  it("har unike id-er", () => {
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("peker bare på plugins som finnes", () => {
    for (const p of PLUGINS) {
      if ("follows" in p) expect(ids).toContain(p.follows);
      if ("needs" in p) expect(ids).toContain(p.needs);
    }
  });
  it("eier hver adresse bare én gang", () => {
    const routes = PLUGIN_ROUTES.map(([r]) => r);
    expect(new Set(routes).size).toBe(routes.length);
  });
  it("har ulike plasser i Funksjoner", () => {
    const places = PLUGINS.flatMap((p) => ("selfServe" in p ? [p.selfServe] : []));
    expect(new Set(places).size).toBe(places.length);
  });
});
