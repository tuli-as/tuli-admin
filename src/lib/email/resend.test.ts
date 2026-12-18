import { describe, expect, it, vi } from "vitest";
import { emailSandboxed, sandboxAddress, sandboxPayload } from "./resend";

vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));

describe("e-mail sandbox", () => {
  it("is on for development and local sign-ups, off in production", () => {
    expect(emailSandboxed({ NODE_ENV: "development" })).toBe(true);
    expect(emailSandboxed({ NODE_ENV: "production", PROVISION_LOCAL: "1" })).toBe(true);
    expect(emailSandboxed({ NODE_ENV: "production", EMAIL_SANDBOX: "1" })).toBe(true);
    expect(emailSandboxed({ NODE_ENV: "production" })).toBe(false);
    expect(emailSandboxed({ NODE_ENV: "test" })).toBe(false);
  });

  it("sends only to Tuli, with the original recipient in the subject", () => {
    expect(sandboxAddress("kunde@gmail.com", "test@tuli.no")).toBe("test+kunde-gmail.com@tuli.no");
    expect(sandboxAddress("Kari Nordmann <Kari@Firma.no>", "test@tuli.no")).toBe("test+kari-firma.no@tuli.no");
    expect(sandboxAddress("hei@tuli.no", "test@tuli.no")).toBe("hei@tuli.no");
    const p = sandboxPayload({ from: "x", to: ["kunde@gmail.com", "test@tuli.no"], cc: "sjef@firma.no", bcc: ["a@b.no"], subject: "Ordre 12" }, "test@tuli.no");
    expect(p.to).toEqual(["test+kunde-gmail.com@tuli.no", "test@tuli.no"]);
    expect(p.subject).toBe("[til kunde@gmail.com] Ordre 12");
    expect(p).not.toHaveProperty("cc");
    expect(p).not.toHaveProperty("bcc");
    expect(sandboxPayload({ to: "test@tuli.no", subject: "Hei" }, "test@tuli.no").subject).toBe("Hei");
  });
});
