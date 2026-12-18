import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Betalingen i SDK-en (src/plugin-sdk/payments.ts, docs/plugins.md fase 6), uten Stripe: hva som sendes dit, hvem som
// får starte en, og at en betaling som er ferdig, går tilbake til pluginen med referansen den selv valgte.

const created: Record<string, unknown>[] = [];
let gate: string | null = null;
let configured = true;

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "bedrift.no" }) }));
vi.mock("@/lib/live/gate", () => ({ customerGate: async () => gate }));
vi.mock("@/lib/stripe/config", () => ({
  isStripeConfigured: async () => configured,
  platformFeeOre: async () => 0,
  getStripe: async () => ({ checkout: { sessions: { create: async (args: Record<string, unknown>) => (created.push(args), { url: "https://checkout.stripe.com/x" }) } } }),
}));
vi.mock("./registry", () => ({ PLUGIN_ACCESS: { utleie: { access: ["betaling"] }, kalender: { access: ["data"] } } }));

const { definePluginPayments, startPayment } = await import("@/plugin-sdk/payments");

const plugin = "utleie";
const order = { plugin, reference: "12", title: "Leie av sal", amountOre: 50_000, successPath: "/utleie/takk?id=12", cancelPath: "/utleie" };
const session = (metadata: Record<string, string>) => ({ metadata, amount_total: 50_000 }) as unknown as Stripe.Checkout.Session;

beforeEach(() => {
  created.length = 0;
  gate = null;
  configured = true;
});

describe("startPayment", () => {
  it("lager betalingen i pluginens navn, med referansen og bare id-er", async () => {
    expect(await startPayment(order)).toEqual({ url: "https://checkout.stripe.com/x" });
    expect(created[0]).toMatchObject({
      metadata: { kind: "utleie", reference: "12" },
      currency: "nok",
      success_url: "https://bedrift.no/utleie/takk?id=12&betaling={CHECKOUT_SESSION_ID}",
      cancel_url: "https://bedrift.no/utleie",
    });
  });
  it("stopper den som ikke har tilgangen, også Tulis egne navn", async () => {
    await expect(startPayment({ ...order, plugin: "kalender" })).rejects.toThrow("betaling");
    await expect(startPayment({ ...order, plugin: "booking" })).rejects.toThrow("betaling");
    expect(created).toEqual([]);
  });
  it("tar ikke betalt før bedriften er live og har satt opp betaling", async () => {
    gate = "Nettsiden er ikke åpnet ennå.";
    expect(await startPayment(order)).toEqual({ error: gate });
    gate = null;
    configured = false;
    expect(await startPayment(order)).toHaveProperty("error");
    expect(created).toEqual([]);
  });
  it("avviser feil beløp og adresser utenfor nettsiden", async () => {
    for (const bad of [{ amountOre: 100 }, { amountOre: 500.5 }, { successPath: "https://annet.no" }, { cancelPath: "//annet.no" }]) expect(await startPayment({ ...order, ...bad })).toHaveProperty("error");
    expect(created).toEqual([]);
  });
});

describe("definePluginPayments", () => {
  it("gir pluginen betalingen med referansen, og tar imot en avbrutt selv uten failed", async () => {
    const paid = vi.fn(async () => {});
    const handler = definePluginPayments({ id: plugin, paid }).checkout!.utleie;
    expect(await handler.paid(session({ kind: "utleie", reference: "12" }))).toBe(true);
    expect(paid).toHaveBeenCalledWith({ reference: "12", amountOre: 50_000 });
    expect(await handler.paid(session({ kind: "utleie" }))).toBe(false);
    // Uten denne ville betalingen gått videre til ordrene i nettbutikken (src/plugins/payments.ts)
    expect(handler.failed).toBeTypeOf("function");
    await handler.failed!(session({ kind: "utleie", reference: "12" }));
    expect(paid).toHaveBeenCalledTimes(1);
  });
});
