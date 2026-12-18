import { describe, expect, it } from "vitest";
import { DRIFT_PASS_SECONDS, DRIFT_SESSION_SECONDS, signDriftPass, signDriftSession, verifyDriftPass, verifyDriftSession } from "./drift-pass";

const key = "k".repeat(43);
const allowed = ["test@tuli.no"];
const pass = { bedrift: "linde", origin: "https://lindehud.no", email: "Test@Tuli.no ", name: "Test" };
const here = { bedrift: "linde", origin: "https://lindehud.no", allowed };

describe("the pass from the platform's panel into a business's admin", () => {
  it("holds for the business and address it was made for, for one of Tuli's people", () => {
    expect(verifyDriftPass(signDriftPass(pass, key), key, here)).toMatchObject({ email: "test@tuli.no", bedrift: "linde" });
  });

  it("is refused for another business, address, key, a changed pass, or someone no longer at Tuli", () => {
    const t = signDriftPass(pass, key);
    expect(verifyDriftPass(t, key, { ...here, bedrift: "fjellbu" })).toEqual({ error: "business" });
    expect(verifyDriftPass(t, key, { ...here, origin: "https://evil.example" })).toEqual({ error: "origin" });
    expect(verifyDriftPass(t, "x".repeat(43), here)).toEqual({ error: "signature" });
    expect(verifyDriftPass(t, key, { ...here, allowed: [] })).toEqual({ error: "not-tuli" });
    const [p, s] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), bedrift: "fjellbu" })).toString("base64url");
    expect(verifyDriftPass(`${forged}.${s}`, key, { ...here, bedrift: "fjellbu" })).toEqual({ error: "signature" });
    expect(verifyDriftPass("", key, here)).toEqual({ error: "malformed" });
  });

  it("runs out after a minute", () => {
    const now = Date.now();
    const t = signDriftPass(pass, key, now);
    expect(verifyDriftPass(t, key, here, now + (DRIFT_PASS_SECONDS - 1) * 1000)).not.toHaveProperty("error");
    expect(verifyDriftPass(t, key, here, now + (DRIFT_PASS_SECONDS + 1) * 1000)).toEqual({ error: "expired" });
  });

  it("is never made with a short key", () => {
    expect(() => signDriftPass(pass, "kort")).toThrow();
  });
});

describe("the session cookie the pass gives", () => {
  const s = { okt: "00000000-0000-4000-8000-000000000001", bedrift: "linde", email: "test@tuli.no", name: "Test" };

  it("holds at the business it was made for for eight hours", () => {
    const now = Date.now();
    const v = signDriftSession(s, key, now);
    expect(verifyDriftSession(v, key, { bedrift: "linde", allowed }, now)).toMatchObject({ email: "test@tuli.no" });
    expect(verifyDriftSession(v, key, { bedrift: "linde", allowed }, now + (DRIFT_SESSION_SECONDS + 1) * 1000)).toBeNull();
  });

  it("is nothing at another business, with another key, as a pass, or once the person is off the list", () => {
    const v = signDriftSession(s, key);
    expect(verifyDriftSession(v, key, { bedrift: "fjellbu", allowed })).toBeNull();
    expect(verifyDriftSession(v, "x".repeat(43), { bedrift: "linde", allowed })).toBeNull();
    expect(verifyDriftSession(v, key, { bedrift: "linde", allowed: [] })).toBeNull();
    expect(verifyDriftSession(signDriftPass(pass, key), key, { bedrift: "linde", allowed })).toBeNull();
    expect(verifyDriftSession(undefined, key, { bedrift: "linde", allowed })).toBeNull();
    expect(verifyDriftSession(v, undefined, { bedrift: "linde", allowed })).toBeNull();
  });

  it("does not hold without its row's id, as the sessions made before 2026-12-17", () => {
    const old: Partial<typeof s> = { ...s };
    delete old.okt;
    expect(verifyDriftSession(signDriftSession(old as typeof s, key), key, { bedrift: "linde", allowed })).toBeNull();
    expect(verifyDriftSession(signDriftSession({ ...s, okt: "" }, key), key, { bedrift: "linde", allowed })).toBeNull();
    expect(verifyDriftSession(signDriftSession(s, key), key, { bedrift: "linde", allowed })).toMatchObject({ okt: s.okt });
  });
});
