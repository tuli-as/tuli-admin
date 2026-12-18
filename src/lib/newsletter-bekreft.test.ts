import { describe, expect, it, vi } from "vitest";

// Sikkerhetsgjennomgangen 2026-12-16, funn 12: påmelding til nyhetsbrevet krever bekreftelse med en lenke på e-post

const store = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/tenant/context", () => ({ tenantSecret: async (name: string) => (name === "NEWSLETTER_SECRET" ? "hemmelig-nok-for-prove-1234567890" : null) }));
vi.mock("@/lib/email/send", () => ({ emailBaseUrl: async () => "https://linde.example", sendBatch: async () => ({ ok: true }) }));
vi.mock("@/lib/email/templates", () => ({ newsletterEmail: async () => ({}) }));
vi.mock("@/lib/admin/customers", () => ({ listAllCustomers: async () => [] }));
vi.mock("@/db", () => ({ getDb: () => ({}), schema: {} }));
vi.mock("@/lib/settings", () => ({ getSetting: async () => store.value, setSetting: async (_k: string, v: string) => void (store.value = v) }));

const { confirmSlot, confirmUrl, CONFIRM_PER_DAY, markConfirmSent, readConfirm } = await import("./newsletter");
const claim = async (email: string, now: Date) => {
  const slot = await confirmSlot(email, now);
  if (slot === "ok") await markConfirmSent(email, now);
  return slot;
};
const query = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe("the link to confirm a sign-up", () => {
  it("holds for the address and source it was made for, for seven days", async () => {
    const url = await confirmUrl("Kari@Example.no ", "forsiden");
    expect(url.startsWith("https://linde.example/nyhetsbrev/bekreft?")).toBe(true);
    expect(await readConfirm(query(url))).toEqual({ email: "kari@example.no", source: "forsiden" });
    const old = await confirmUrl("kari@example.no", "forsiden", undefined, Date.now() - 8 * 24 * 60 * 60 * 1000);
    expect(await readConfirm(query(old))).toBeNull();
  });

  it("cannot be changed to another address, source or time", async () => {
    const q = query(await confirmUrl("kari@example.no", "forsiden"));
    expect(await readConfirm({ ...q, e: "ola@example.no" })).toBeNull();
    expect(await readConfirm({ ...q, k: "kampanje" })).toBeNull();
    expect(await readConfirm({ ...q, x: String(Number(q.x) + 3600) })).toBeNull();
    expect(await readConfirm({ ...q, t: "x".repeat(32) })).toBeNull();
    expect(await readConfirm({})).toBeNull();
  });
});

describe("confirmation e-mails per day", () => {
  it("are one per address, and at most CONFIRM_PER_DAY for the business", async () => {
    const day = new Date("2026-12-17T12:00:00Z");
    store.value = null;
    // Nothing is counted before the e-mail is sent
    expect(await confirmSlot("kari@example.no", day)).toBe("ok");
    expect(await confirmSlot("kari@example.no", day)).toBe("ok");
    expect(await claim("kari@example.no", day)).toBe("ok");
    expect(await claim("KARI@example.no", day)).toBe("sent");
    for (let i = 1; i < CONFIRM_PER_DAY; i++) expect(await claim(`p${i}@example.no`, day)).toBe("ok");
    expect(await claim("en-til@example.no", day)).toBe("full");
    // A new day starts again
    expect(await claim("kari@example.no", new Date("2026-12-18T12:00:00Z"))).toBe("ok");
  });
});
