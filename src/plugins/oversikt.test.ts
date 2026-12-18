import { describe, expect, it, vi } from "vitest";
import type { TenantModules, TenantSettings } from "@/lib/tenant/types";

// Fase 2 i docs/plugins.md: «Kom i gang», det fjerde kortet og navnet på dagens salg på Oversikt kommer nå fra
// pluginene (src/plugins/<id>/server.ts). Forventningene under er det den gamle koden ga (GettingStarted.tsx og
// admin page.tsx før endringen), skrevet ut for hånd.

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: () => ({}), schema: {} }));
vi.mock("@/lib/admin/dashboard", () => ({ countOrdersToSend: async () => 3, countBookingsToday: async () => 0, countStockWarnings: async () => ({ soldOut: 1, lowStock: 0 }) }));

const { startSteps } = await import("@/app/admin/(beskyttet)/getting-started");
const { pluginAttention, pluginOrdersToday, pluginWaiting } = await import("./server");
// Uten et abonnement er det ikke noe å gå live med (src/lib/live/rules.ts)
const PUBLISER = (await import("@/lib/live/rules")).HAS_SUBSCRIPTION ? "Gå live og publiser nettsiden" : "Publiser nettsiden";
const shop = (await import("./shop/server")).default;
const booking = (await import("./booking/server")).default;
const courses = (await import("./courses/server")).default;

const settings = (s: Partial<TenantSettings> = {}) => ({ shipping: {}, ...s }) as TenantSettings;
const labels = (steps: { label: string; done: boolean }[]) => steps.map((x) => `${x.done ? "✓" : "·"} ${x.label}`);

describe("«Kom i gang»", () => {
  it("en ny bedrift med nettbutikk, timebestilling og kurs", () => {
    const modules: TenantModules = { shop: true, booking: true, courses: true };
    const s = settings();
    const steps = startSteps({ modules, settings: s, orgNumber: "", sitePublished: false }, [...shop.start!.steps(0, s), ...booking.start!.steps(0, s), ...courses.start!.steps(0, s)]);
    expect(labels(steps)).toEqual([
      "· Legg inn logoen",
      "· Skriv teksten på forsiden",
      "· Legg inn telefon, adresse og åpningstider",
      "· Legg inn de første varene",
      "· Sett fraktprisen",
      "· Sett opp timebestilling: hvem kundene bestiller hos, og hva",
      "· Lag og publiser det første kurset",
      "· Legg inn organisasjonsnummeret når dere har det",
      `· ${PUBLISER}`,
      "· Koble til betaling med kort",
    ]);
  });
  it("det som er gjort, er krysset av", () => {
    const s = settings({ shipping: { setAt: "2026-12-01" } as TenantSettings["shipping"], phone: "1", address: "Gate 1", stripeConnect: { active: true } as TenantSettings["stripeConnect"] });
    const steps = startSteps({ modules: { shop: true }, settings: s, orgNumber: "123456789", sitePublished: true }, shop.start!.steps(4, s));
    expect(labels(steps)).toEqual([
      "· Legg inn logoen",
      "· Skriv teksten på forsiden",
      "✓ Legg inn telefon, adresse og åpningstider",
      "✓ Legg inn de første varene",
      "✓ Sett fraktprisen",
      `✓ ${PUBLISER}`,
      "✓ Koble til betaling med kort",
    ]);
  });
  it("betaling bare for det kundene betaler for på nett (nettbutikk, timebestilling, gavekort og kurs)", () => {
    const pays = (modules: TenantModules) => startSteps({ modules, settings: settings(), orgNumber: "1", sitePublished: false }, []).some((x) => x.label === "Koble til betaling med kort");
    expect([pays({}), pays({ blog: true, club: true }), pays({ giftCards: true }), pays({ courses: true }), pays({ booking: true })]).toEqual([false, false, true, true, true]);
  });
});

describe("Oversikt", () => {
  it("dagens salg heter det som selges", () => {
    expect(pluginOrdersToday({})).toBeNull();
    expect(pluginOrdersToday({ booking: true })).toBeNull();
    expect(pluginOrdersToday({ shop: true, giftCards: true })).toEqual({ label: "Bestillinger i dag", href: "/admin/ordrer" });
    expect(pluginOrdersToday({ giftCards: true })).toEqual({ label: "Gavekort solgt i dag", href: "/admin/gavekort" });
  });
  it("det fjerde kortet: ordrer til sending før dagens timer", async () => {
    expect(await pluginWaiting({})).toBeNull();
    expect(await pluginWaiting({ shop: true, booking: true })).toEqual({ label: "Ordrer til sending", n: 3, note: "Venter på deg", href: "/admin/ordrer?status=sending" });
    expect(await pluginWaiting({ booking: true })).toEqual({ label: "Timer i dag", n: 0, note: "Ingen i dag", href: "/admin/booking" });
  });
  it("«Trenger deg nå» har lageret bare med nettbutikken", async () => {
    expect(await pluginAttention({ booking: true })).toEqual([]);
    expect((await pluginAttention({ shop: true })).map((a) => [a.label, a.n, a.href])).toEqual([
      ["utsolgt", 1, "/admin/produkter?status=utsolgt"],
      ["med lavt lager", 0, "/admin/produkter?status=lavt"],
    ]);
  });
});
