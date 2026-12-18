import { afterEach, describe, expect, it, vi } from "vitest";
import { platformFrom, platformFromAddress } from "./platform-sender";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

describe("Tuli's sender", () => {
  afterEach(() => {
    delete process.env.PLATFORM_EMAIL_FROM_ADDRESS;
  });

  it("sends from Tuli's sending subdomain with the business's name", () => {
    expect(platformFromAddress()).toBe("post@send.tuli.no");
    expect(platformFrom("Fjellbu Honning")).toBe("Fjellbu Honning <post@send.tuli.no>");
  });

  it("can use another address", () => {
    process.env.PLATFORM_EMAIL_FROM_ADDRESS = " varsel@send.tuli.no ";
    expect(platformFrom("Linde Hudklinikk")).toBe("Linde Hudklinikk <varsel@send.tuli.no>");
  });

  it("keeps the header whole whatever the name is", () => {
    expect(platformFrom('Kari "<ond>"\r\nBcc: x@y.no')).toBe("Kari ondBcc: x@y.no <post@send.tuli.no>");
    expect(platformFrom("  ")).toBe("Tuli <post@send.tuli.no>");
  });
});
