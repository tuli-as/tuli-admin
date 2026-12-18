import { describe, expect, it } from "vitest";
import { adminMode, hasSelfServeAdmin, siteEditor } from "./admin-mode";

describe("the self-serve admin", () => {
  it("is on for a business that signed up itself, with the builder", () => {
    expect(adminMode({ createdVia: "registrering", settings: {} })).toBe(true);
    expect(hasSelfServeAdmin({ createdVia: "registrering", settings: {} })).toBe(true);
  });

  it("is the admin only for a business set up by Tuli that has it", () => {
    expect(adminMode({ createdVia: "manuell", settings: { selfServeAdmin: true } })).toBe("admin");
    expect(hasSelfServeAdmin({ createdVia: "manuell", settings: { selfServeAdmin: true } })).toBe(true);
  });

  it("is off for a business set up by Tuli without it", () => {
    expect(adminMode({ createdVia: "manuell", settings: {} })).toBe(false);
    expect(hasSelfServeAdmin({ createdVia: "manuell", settings: {} })).toBe(false);
  });
});

describe("how the website is edited", () => {
  it("is the builder for a business that signed up itself", () => {
    expect(siteEditor({ createdVia: "registrering", settings: {} })).toBe("standard");
  });
  it("is the builder for a business set up by Tuli on the standard template, and the menu has Nettside then", () => {
    const business = { createdVia: "manuell", settings: { selfServeAdmin: true, theme: "standard" } };
    expect(siteEditor(business)).toBe("standard");
    expect(adminMode(business)).toBe(true);
  });
  it("is not open without the self-serve admin, or before Tuli has moved it to the standard template", () => {
    expect(siteEditor({ createdVia: "manuell", settings: { selfServeAdmin: true, theme: "egen" } })).toBeNull();
    expect(siteEditor({ createdVia: "manuell", settings: { selfServeAdmin: true } })).toBeNull();
    expect(siteEditor({ createdVia: "manuell", settings: { theme: "standard" } })).toBeNull();
  });
});
