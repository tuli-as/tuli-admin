import { describe, expect, it } from "vitest";
import { isState, newState, safePath, signAssertion, verifyAssertion } from "./assertion";

const key = "k".repeat(43);
const base = { bedrift: "linde", origin: "https://linde.tuli.no", neste: "/admin", sub: "123", email: "eier@example.com", name: "Eier", image: null, state: newState() };

describe("the note from Tuli-konto to a business", () => {
  it("is accepted by the business and address it was made for", () => {
    const t = signAssertion(base, key);
    expect(verifyAssertion(t, key, { bedrift: "linde", origin: "https://linde.tuli.no" })).toMatchObject({ email: "eier@example.com", sub: "123" });
  });

  it("is refused for another business, another address, another key, or when changed", () => {
    const t = signAssertion(base, key);
    expect(verifyAssertion(t, key, { bedrift: "fjellbu", origin: "https://linde.tuli.no" })).toEqual({ error: "business" });
    expect(verifyAssertion(t, key, { bedrift: "linde", origin: "https://evil.example" })).toEqual({ error: "origin" });
    expect(verifyAssertion(t, "x".repeat(43), { bedrift: "linde", origin: "https://linde.tuli.no" })).toEqual({ error: "signature" });
    const [p, s] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), email: "annen@example.com" })).toString("base64url");
    expect(verifyAssertion(`${forged}.${s}`, key, { bedrift: "linde", origin: "https://linde.tuli.no" })).toEqual({ error: "signature" });
  });

  it("carries the state from the browser that started, and is refused without it", () => {
    expect(isState(base.state)).toBe(true);
    expect(verifyAssertion(signAssertion(base, key), key, { bedrift: "linde", origin: "https://linde.tuli.no" })).toMatchObject({ state: base.state });
    for (const state of ["", "kort", "a".repeat(80), "æøå".repeat(10)]) {
      expect(verifyAssertion(signAssertion({ ...base, state }, key), key, { bedrift: "linde", origin: "https://linde.tuli.no" }), state).toEqual({ error: "malformed" });
    }
  });

  it("runs out after two minutes", () => {
    const t = signAssertion(base, key, Date.now() - 3 * 60_000);
    expect(verifyAssertion(t, key, { bedrift: "linde", origin: "https://linde.tuli.no" })).toEqual({ error: "expired" });
  });

  it("only sends people to paths on the same address", () => {
    expect(safePath("/admin/ordrer")).toBe("/admin/ordrer");
    expect(safePath("//evil.example")).toBe("/admin");
    expect(safePath("https://evil.example")).toBe("/admin");
    expect(safePath("/\\evil.example")).toBe("/admin");
  });
});
