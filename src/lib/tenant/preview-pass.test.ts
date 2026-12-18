import { describe, expect, it } from "vitest";
import { PREVIEW_SECONDS, signPreview, verifyPreview } from "./preview-pass";

const KEY = "k".repeat(40);

// Sikkerhetsgjennomgangen 2026-12-16: the proxy showed hidden functions to any cookie named __prerender_bypass
describe("the owner's preview, as the proxy checks it", () => {
  it("is the preview only when signed for this business and not run out", () => {
    const now = Date.now();
    const pass = signPreview("linde", KEY, now);
    expect(verifyPreview(pass, KEY, "linde", now)).toBe(true);
    expect(verifyPreview(pass, KEY, "en-annen", now)).toBe(false);
    expect(verifyPreview(pass, "x".repeat(40), "linde", now)).toBe(false);
    expect(verifyPreview(pass, KEY, "linde", now + (PREVIEW_SECONDS + 1) * 1000)).toBe(false);
  });

  it("is never a cookie someone made up", () => {
    const pass = signPreview("linde", KEY);
    for (const bad of ["", "1", "linde", "linde.99999999999", `${pass}x`, pass.replace("linde", "lindx"), "linde.99999999999.abc"]) {
      expect(verifyPreview(bad, KEY, "linde")).toBe(false);
    }
    expect(verifyPreview(pass, undefined, "linde")).toBe(false);
  });
});
