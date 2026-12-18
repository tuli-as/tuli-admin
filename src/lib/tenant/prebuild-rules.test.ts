import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { isPrebuilt } from "./prebuild-rules";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

const shop = { status: "active", sitePublished: true, domains: ["eksempel.no", "eksempel.localhost"], createdVia: "manuell", plan: "aktiv", settings: {} } as unknown as Parameters<typeof isPrebuilt>[0];

describe("isPrebuilt", () => {
  it("takes the businesses that are open on their own domain", () => {
    expect(isPrebuilt(shop)).toBe(true);
    expect(isPrebuilt({ ...shop, domains: ["eksempel.tuli.no", "eksempel.localhost", "eksempel-plattform-test.vercel.app"] })).toBe(false);
    expect(isPrebuilt({ ...shop, domains: [] })).toBe(false);
    expect(isPrebuilt({ ...shop, domains: ["ikketuli.no"] })).toBe(true);
  });
  it("leaves out those that are not open to visitors", () => {
    expect(isPrebuilt({ ...shop, sitePublished: false })).toBe(false);
    expect(isPrebuilt({ ...shop, status: "paused" })).toBe(false);
  });
});

describe("revalidateSitePath", () => {
  it("is always awaited, so the page is cleared before the action answers", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/tenant\/(cache|prebuild-rules\.test)\.ts$/.test(f))
      .map((f) => `src/${f}`)
      .filter((f) => readFileSync(f, "utf8").includes("revalidateSitePath("));
    expect(files.length).toBeGreaterThan(5);
    const missing = files.flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /(?<!await )revalidateSitePath\(/.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(missing).toEqual([]);
  });
});
