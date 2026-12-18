import { beforeEach, describe, expect, it, vi } from "vitest";

// Fase 3 i docs/plugins.md: hver betaling fra Stripe og Vipps skal gå til samme funksjon, med det samme, som før
// betalingen ble sendt videre til pluginene. Testen ble skrevet og kjørt mot den gamle koden (events.ts,
// checkout.ts og vipps-orders.ts før endringen), og skal gå gjennom uendret etter.

const calls: [string, unknown[]][] = [];
const spy = (name: string, result?: unknown) =>
  vi.fn(async (...args: unknown[]) => {
    calls.push([name, args]);
    return typeof result === "function" ? (result as (...a: unknown[]) => unknown)(...args) : result;
  });

let session: Record<string, unknown> = {};
let ordersFound: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/stripe/config", () => ({ getStripe: async () => ({ checkout: { sessions: { retrieve: async () => session } } }), platformFeeOre: () => 0 }));
vi.mock("@/plugins/booking/lib/payment", () => ({
  markBookingPaid: spy("markBookingPaid", true),
  markFeePaid: spy("markFeePaid", true),
  releaseHeldBooking: spy("releaseHeldBooking"),
  syncBookingVipps: spy("syncBookingVipps", "pending"),
}));
vi.mock("@/plugins/courses/lib/signup", () => ({ markCoursePaid: spy("markCoursePaid", true), releaseCourseCheckout: spy("releaseCourseCheckout") }));
vi.mock("@/plugins/shop/api/orders", () => ({ markOrderPaid: spy("markOrderPaid", true), cancelPendingOrder: spy("cancelPendingOrder") }));
vi.mock("@/plugins/giftCards/lib/gift-cards", () => ({
  markGiftCardPaid: spy("markGiftCardPaid", true),
  ensureBonusGiftCard: spy("ensureBonusGiftCard"),
  cancelPendingGiftCard: spy("cancelPendingGiftCard"),
}));
vi.mock("@/lib/email/notify", () => ({ sendOrderPaidEmails: spy("sendOrderPaidEmails"), sendGiftCardPaidEmails: spy("sendGiftCardPaidEmails") }));
vi.mock("@/lib/tenant/context", () => ({
  afterForTenant: async (job: () => unknown) => job(),
  getTenant: async () => ({ name: "Test" }),
  getSite: async () => ({ siteUrl: "https://test" }),
  hasModule: async () => true,
}));
vi.mock("@/lib/kasse/terminal", () => ({ settleCard: spy("settleCard") }));
vi.mock("@/lib/kasse/vipps", () => ({ syncCashVipps: spy("syncCashVipps") }));
vi.mock("@/lib/vipps", () => ({ getPayment: spy("getPayment") }));
vi.mock("@/lib/settings", () => ({ getSetting: async () => null, setSetting: async () => {} }));
vi.mock("@/db", () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: async () => ordersFound }) }) }),
  schema: { orders: { vippsReference: "vippsReference" } },
}));

const { handleStripeEvent } = await import("@/lib/stripe/events");
const { syncPaidSession } = await import("@/lib/stripe/checkout");
const { syncVippsReference } = await import("@/lib/payments/vipps-orders");

const paid = (metadata: Record<string, string>, extra: Record<string, unknown> = {}) => {
  session = { id: "cs_1", payment_status: "paid", metadata, payment_intent: "pi_1", customer_details: { email: "a@b.no", name: "Kari", phone: "+47 1" }, ...extra };
  return session;
};
const event = (type: string, object: Record<string, unknown>) => ({ type, data: { object } }) as never;
const names = () => calls.map(([n]) => n);

beforeEach(() => {
  calls.length = 0;
  ordersFound = [];
});

describe("Stripe: betalt", () => {
  it("time, kurs og gebyr går til booking og kurs", async () => {
    const s = paid({ kind: "booking" });
    expect(await syncPaidSession("cs_1")).toBe(true);
    expect(calls).toEqual([["markBookingPaid", [s]]]);
    calls.length = 0;
    paid({ kind: "course" });
    expect(await syncPaidSession("cs_1")).toBe(true);
    paid({ kind: "booking_fee" });
    expect(await syncPaidSession("cs_1")).toBe(true);
    expect(names()).toEqual(["markCoursePaid", "markFeePaid"]);
  });
  it("gavekort, med bonus og e-post", async () => {
    paid({ kind: "giftcard", giftCardId: "7", bonusOre: "5000" });
    expect(await syncPaidSession("cs_1")).toBe(true);
    expect(calls).toEqual([
      ["markGiftCardPaid", [7, { buyerEmail: "a@b.no", buyerName: "Kari", paymentIntentId: "pi_1" }]],
      ["ensureBonusGiftCard", [7, 5000]],
      ["sendGiftCardPaidEmails", [7]],
    ]);
    calls.length = 0;
    paid({ kind: "giftcard" });
    expect(await syncPaidSession("cs_1")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("ordre i nettbutikken, også med en ukjent kind", async () => {
    paid(
      { orderId: "12", giftCardOre: "1000", delivery: "pickup" },
      {
        amount_total: 50000,
        total_details: { amount_discount: 3000 },
        shipping_cost: { amount_total: 0, shipping_rate: { metadata: {} } },
        collected_information: { shipping_details: { name: "Ola", address: { line1: "Gate 1", postal_code: "0150", city: "Oslo", country: "NO" } } },
        discounts: [{ promotion_code: { code: "SOMMER" } }],
      }
    );
    expect(await syncPaidSession("cs_1")).toBe(true);
    expect(calls).toEqual([
      [
        "markOrderPaid",
        [
          12,
          {
            email: "a@b.no",
            name: "Ola",
            phone: "+47 1",
            addressLine1: "Gate 1",
            addressLine2: undefined,
            postalCode: "0150",
            city: "Oslo",
            country: "NO",
            paymentIntentId: "pi_1",
            shippingMethod: "pickup",
            shippingOre: 0,
            discountOre: 2000,
            discountCode: "SOMMER",
            totalOre: 50000,
          },
        ],
      ],
      ["sendOrderPaidEmails", [12]],
    ]);
    calls.length = 0;
    paid({ kind: "noe-annet", orderId: "13" });
    expect(await syncPaidSession("cs_1")).toBe(true);
    expect(names()).toEqual(["markOrderPaid", "sendOrderPaidEmails"]);
  });
  it("ikke betalt, eller uten noe å koble til", async () => {
    session = { id: "cs_1", payment_status: "unpaid", metadata: { kind: "booking" } };
    expect(await syncPaidSession("cs_1")).toBe(false);
    paid({});
    expect(await syncPaidSession("cs_1")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("webhooken for betalt bruker det samme", async () => {
    paid({ kind: "course" });
    await handleStripeEvent(event("checkout.session.async_payment_succeeded", { id: "cs_1" }));
    expect(names()).toEqual(["markCoursePaid"]);
  });
});

describe("Stripe: feilet eller utløpt", () => {
  it("frigjør det som var holdt av", async () => {
    const course = { id: "cs_2", metadata: { kind: "course" } };
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_1", metadata: { kind: "booking", bookingId: "5" } }));
    await handleStripeEvent(event("checkout.session.async_payment_failed", course));
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_3", metadata: { kind: "giftcard", giftCardId: "7" } }));
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_4", metadata: { orderId: "12" } }));
    expect(calls).toEqual([
      ["releaseHeldBooking", [5]],
      ["releaseCourseCheckout", [course]],
      ["cancelPendingGiftCard", [7]],
      ["cancelPendingOrder", [12]],
    ]);
  });
  it("gebyr og ukjent gjør ingenting", async () => {
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_5", metadata: { kind: "booking_fee", bookingId: "5" } }));
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_6", metadata: {} }));
    await handleStripeEvent(event("checkout.session.expired", { id: "cs_7" }));
    expect(calls).toEqual([]);
  });
  it("kortbetaling i kassen går til kassen, uendret", async () => {
    const pi = { id: "pi_9", metadata: { kind: "cash" } };
    await handleStripeEvent(event("payment_intent.succeeded", pi));
    await handleStripeEvent(event("payment_intent.succeeded", { id: "pi_8", metadata: { kind: "booking" } }));
    expect(calls).toEqual([["settleCard", [pi]]]);
  });
});

describe("Vipps", () => {
  it("referansen går til kassen eller timebestillingen", async () => {
    expect(await syncVippsReference("abc-k12-x")).toBeNull();
    expect(await syncVippsReference("abc-t5-x")).toBeNull();
    expect(await syncVippsReference("abc-o5-x")).toBeNull();
    expect(calls).toEqual([
      ["syncCashVipps", ["abc-k12-x"]],
      ["syncBookingVipps", ["abc-t5-x"]],
    ]);
  });
  it("en ordre med referansen går til nettbutikken", async () => {
    ordersFound = [{ id: 3, vippsReference: "abc-t5-x", status: "paid" }];
    expect(await syncVippsReference("abc-t5-x")).toBe("paid");
    expect(calls).toEqual([]);
  });
});
