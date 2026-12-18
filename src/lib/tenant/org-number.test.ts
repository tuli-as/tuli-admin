import { describe, expect, it } from "vitest";
import { companyName, validOrgNumber } from "./org-number";

describe("organisation numbers", () => {
  it("checks the organisation number's check digit", () => {
    expect(validOrgNumber("937343922")).toBe("937343922");
    expect(validOrgNumber("937 343 922")).toBe("937343922");
    expect(validOrgNumber("974760673")).toBe("974760673");
    expect(validOrgNumber("937343923")).toBeNull();
    expect(validOrgNumber("12345")).toBeNull();
  });

  it("writes the registered name as people write it", () => {
    expect(companyName("TULI TECHNOLOGIES AS")).toBe("Tuli Technologies AS");
    expect(companyName("FJELLHUD AESTHETICS AS")).toBe("Fjellhud Aesthetics AS");
    expect(companyName("LYNGBØ GÅRD ENK")).toBe("Lyngbø Gård ENK");
    expect(companyName("HUD-OG LASERKLINIKKEN DA")).toBe("Hud-Og Laserklinikken DA");
  });
});
