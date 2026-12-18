import { describe, expect, it, vi } from "vitest";
import { GOOGLE_REDIRECT_URIS, googleRedirectURI, isBusinessOrigin, kontoOrigin, kontoOriginFor, localCallbackTarget, withoutTokens } from "./tuli-konto-rules";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

describe("Tuli-konto rules", () => {
  it("answers only on its own addresses, and on app.localhost only in development", () => {
    expect(kontoOrigin("app.tuli.no", false)).toBe("https://app.tuli.no");
    expect(kontoOrigin("APP.TULI.NO.", false)).toBe("https://app.tuli.no");
    expect(kontoOrigin("app-plattform-test.vercel.app", false)).toBe("https://app-plattform-test.vercel.app");
    expect(kontoOrigin("app.localhost:3000", true)).toBe("http://app.localhost:3000");
    expect(kontoOrigin("app.localhost:3000", false)).toBeNull();
    expect(kontoOrigin("lindehud.no", true)).toBeNull();
    expect(kontoOrigin("linde.tuli.no", false)).toBeNull();
  });

  it("gives Google one redirect URI per address, and plain localhost on this machine", () => {
    expect(GOOGLE_REDIRECT_URIS).toEqual([
      "https://app.tuli.no/api/auth/callback/google",
      "https://app-plattform-test.vercel.app/api/auth/callback/google",
      "http://localhost:3000/api/auth/callback/google",
    ]);
    expect(googleRedirectURI("http://app.localhost:4000")).toBe("http://localhost:4000/api/auth/callback/google");
  });

  it("sends Google's answer on localhost on to app.localhost, only in development", () => {
    expect(localCallbackTarget("localhost:3000", "/api/auth/callback/google", true)).toBe("http://app.localhost:3000/api/auth/callback/google");
    expect(localCallbackTarget("localhost:3000", "/api/auth/callback/google", false)).toBeNull();
    expect(localCallbackTarget("localhost:3000", "/admin", true)).toBeNull();
    expect(localCallbackTarget("lindehud.no", "/api/auth/callback/google", true)).toBeNull();
  });

  it("never keeps Google's tokens", () => {
    const row = withoutTokens({ id: "a", providerId: "google", accessToken: "x", refreshToken: "y", idToken: "z", accessTokenExpiresAt: new Date() });
    expect(row).toMatchObject({ id: "a", providerId: "google", accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null });
  });

  it("finds Tuli-konto from a business's address", () => {
    expect(kontoOriginFor("din-bedrift.localhost:3000")).toBe("http://app.localhost:3000");
    expect(kontoOriginFor("linde-plattform-test.vercel.app")).toBe("https://app.tuli.no");
    expect(kontoOriginFor("lindehud.no")).toBe("https://app.tuli.no");
  });

  it("sends notes back only to the business's own addresses", () => {
    const domains = ["linde.tuli.no", "linde.no"];
    expect(isBusinessOrigin("https://linde.no", "linde", domains, false)).toBe(true);
    expect(isBusinessOrigin("https://linde-plattform-test.vercel.app", "linde", domains, false)).toBe(true);
    expect(isBusinessOrigin("http://linde.localhost:3000", "linde", domains, true)).toBe(true);
    expect(isBusinessOrigin("http://linde.localhost:3000", "linde", domains, false)).toBe(false);
    expect(isBusinessOrigin("https://lindehud.no", "linde", domains, true)).toBe(false);
    expect(isBusinessOrigin("http://linde.no", "linde", domains, false)).toBe(false);
    expect(isBusinessOrigin("https://linde.no/sti", "linde", domains, false)).toBe(false);
    expect(isBusinessOrigin("https://linde.no.evil.example", "linde", domains, false)).toBe(false);
  });
});
