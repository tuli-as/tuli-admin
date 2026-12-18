import { describe, expect, it } from "vitest";
import { localPath } from "./safe-path";

// Sikkerhetsgjennomgangen 2026-12-16: a return path after a login must stay on the site, also in the ways browsers
// read an address (backslash as slash, tab and line breaks left out)
describe("localPath", () => {
  it("keeps a path on the site, with its query and hash", () => {
    expect(localPath("/konto/ordrer?side=2#topp", "/konto")).toBe("/konto/ordrer?side=2#topp");
    expect(localPath("/", "/konto")).toBe("/");
  });

  it("never sends to another site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "/\t/evil.com", "/\n/evil.com", "/\\\\evil.com", "https://evil.com", "evil.com", "", null, undefined]) {
      expect(localPath(bad as string, "/konto")).toBe("/konto");
    }
  });
});
