import { describe, expect, it, vi } from "vitest";
import { isAppHost, subdomainHost, tuliSubdomain } from "./hosts";
import { slugFromName, slugProblem } from "./slug";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

describe("business names", () => {
  it("makes an address from the company name", () => {
    expect(slugFromName("Linde Hudstudio AS")).toBe("linde-hudstudio");
    expect(slugFromName("Lyngbø Gård & Honning")).toBe("lyngbo-gard-honning");
    expect(slugFromName("Ærlig Sko ENK")).toBe("aerlig-sko");
    expect(slugFromName("Café Évian")).toBe("cafe-evian");
    expect(slugFromName("A".repeat(50))).toHaveLength(30);
  });

  it("refuses short, long, reserved and odd names", () => {
    expect(slugProblem("linde-hudstudio")).toBeNull();
    expect(slugProblem("ab")).not.toBeNull();
    expect(slugProblem("a".repeat(31))).not.toBeNull();
    expect(slugProblem("app")).not.toBeNull();
    expect(slugProblem("-linde")).not.toBeNull();
    expect(slugProblem("linde--hud")).not.toBeNull();
    expect(slugProblem("Linde")).not.toBeNull();
  });
});

describe("Tuli's hostnames", () => {
  it("reads the business from <slug>.tuli.no", () => {
    expect(tuliSubdomain("linde.tuli.no")).toBe("linde");
    expect(tuliSubdomain("linde-hudstudio.tuli.no")).toBe("linde-hudstudio");
    expect(subdomainHost("linde")).toBe("linde.tuli.no");
  });

  it("does not take Tuli's own names, deeper levels or other domains", () => {
    expect(tuliSubdomain("app.tuli.no")).toBeNull();
    expect(tuliSubdomain("www.tuli.no")).toBeNull();
    expect(tuliSubdomain("tuli.no")).toBeNull();
    expect(tuliSubdomain("a.b.tuli.no")).toBeNull();
    expect(tuliSubdomain("linde.tuli.no.evil.com")).toBeNull();
    expect(tuliSubdomain("lindehud.no")).toBeNull();
  });

  it("knows where sign-up lives", () => {
    expect(isAppHost("app.tuli.no")).toBe(true);
    expect(isAppHost("app-plattform-test.vercel.app")).toBe(true);
    expect(isAppHost("linde.tuli.no")).toBe(false);
  });
});
