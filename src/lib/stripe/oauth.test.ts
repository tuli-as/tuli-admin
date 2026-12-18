import { randomBytes } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

vi.mock("server-only", () => ({}));
beforeAll(() => {
  process.env.PLATFORM_SECRET_KEY = randomBytes(32).toString("base64");
  process.env.STRIPE_CONNECT_CLIENT_ID = "ca_test";
});
afterEach(() => vi.useRealTimers());

describe("Stripe OAuth state", () => {
  it("comes back with the business and the admin", async () => {
    const { makeState, readState } = await import("./oauth");
    expect(readState(makeState("linde", "eier@example.com"))).toMatchObject({ tenant: "linde", by: "eier@example.com" });
  });

  it("is refused when changed, to another business", async () => {
    const { makeState, readState } = await import("./oauth");
    const [body, mac] = makeState("linde", "eier@example.com").split(".");
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), tenant: "fjellbu" })).toString("base64url");
    expect(readState(`${other}.${mac}`)).toBeNull();
    expect(readState("tull")).toBeNull();
    expect(readState(null)).toBeNull();
  });

  it("is refused after 30 minutes", async () => {
    const { makeState, readState } = await import("./oauth");
    const state = makeState("linde", "eier@example.com");
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 31 * 60_000);
    expect(readState(state)).toBeNull();
  });

  it("asks Stripe for read_write, back to app.tuli.no", async () => {
    const { authorizeUrl } = await import("./oauth");
    const url = new URL(authorizeUrl("s", "post@example.com"));
    expect(url.origin + url.pathname).toBe("https://connect.stripe.com/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ response_type: "code", client_id: "ca_test", scope: "read_write", redirect_uri: "https://app.tuli.no/api/stripe/oauth", state: "s", "stripe_user[email]": "post@example.com" });
  });
});
