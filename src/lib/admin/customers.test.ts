import { describe, expect, it, vi } from "vitest";

// customers.ts is server code; only its pure merge is tested here
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ getDb: vi.fn(), schema: {} }));
vi.mock("@/lib/auth/owners", () => ({ ownerEmails: vi.fn(), platformAdminEmails: vi.fn() }));
vi.mock("@/lib/tenant/context", () => ({ hasModule: vi.fn() }));

const { mergeBookingCustomers } = await import("./customers");

const row = (email: string, kept: number, at: string, name = "", user_id = "") => ({ email, name, phone: "", user_id, kept, first_at: at, last_at: at });

describe("customers from bookings and course sign-ups (simulering 2026-11-29, F3)", () => {
  it("gives one row per e-mail, with the bookings and the courses counted", () => {
    const merged = mergeBookingCustomers(
      [row("Kari@Example.no", 2, "2026-11-01T10:00:00Z", "Kari"), row("ola@example.no", 1, "2026-11-02T10:00:00Z", "Ola")],
      [row("kari@example.no", 1, "2026-11-20T10:00:00Z", "Kari Nord", "u1")]
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((c) => c.email === "kari@example.no")).toMatchObject({ bookings: 2, courses: 1, name: "Kari Nord", userId: "u1" });
    expect(merged.find((c) => c.email === "ola@example.no")).toMatchObject({ bookings: 1, courses: 0 });
  });

  it("keeps the first and the last time, and leaves out rows without an e-mail", () => {
    const [kari, ...rest] = mergeBookingCustomers([row("kari@example.no", 1, "2026-11-20T10:00:00Z"), row(" ", 1, "2026-11-20T10:00:00Z")], [row("kari@example.no", 0, "2026-10-01T10:00:00Z")]);
    expect(rest).toHaveLength(0);
    expect(kari.firstAt.toISOString()).toBe("2026-10-01T10:00:00.000Z");
    expect(kari.lastAt.toISOString()).toBe("2026-11-20T10:00:00.000Z");
  });
});
