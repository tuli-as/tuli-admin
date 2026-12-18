import { beforeEach, describe, expect, it, vi } from "vitest";

// Sikkerhetsgjennomgangen 2026-12-16: anyone can sign up with an address without proving it is theirs,
// so a login with an admin's e-mail only gives admin when the e-mail is confirmed.

const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string; name: string; emailVerified: boolean } }));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("./server", () => ({
  isAuthConfigured: async () => true,
  getAuth: async () => ({ getSession: async () => ({ data: session.user ? { user: session.user, session: { createdAt: new Date(), expiresAt: new Date() } } : null }) }),
}));
vi.mock("./admin-access", () => ({
  isAdminEmail: async (email: string) => email === "eier@example.com",
  accessForEmail: async () => ({ role: "eier", areas: [] }),
  getAdminEmails: async () => new Set(["eier@example.com"]),
}));
vi.mock("./owners", () => ({ ownerEmails: async () => ["eier@example.com"], platformAdminEmails: () => [] }));
vi.mock("@/lib/tenant/context", () => ({ getTenantId: async () => "linde" }));
vi.mock("@/lib/app/session", () => ({ appAdminDevice: async () => null, authUser: async () => null }));

const { getAdmin, requireAdminPage } = await import("./admin");

describe("admin with a login at the business", () => {
  beforeEach(() => {
    session.user = null;
  });

  it("is not given to an e-mail that is not confirmed", async () => {
    session.user = { id: "u1", email: "eier@example.com", name: "Eier", emailVerified: false };
    expect(await getAdmin()).toBeNull();
  });

  it("sends an unconfirmed admin e-mail to the login with the reason", async () => {
    session.user = { id: "u1", email: "eier@example.com", name: "Eier", emailVerified: false };
    await expect(requireAdminPage()).rejects.toThrow("redirect:/admin/logg-inn?grunn=bekreft");
  });

  it("is given to a confirmed admin e-mail", async () => {
    session.user = { id: "u1", email: "eier@example.com", name: "Eier", emailVerified: true };
    expect(await getAdmin()).toEqual({ id: "u1", email: "eier@example.com", name: "Eier" });
  });

  it("is not given to a confirmed e-mail without access", async () => {
    session.user = { id: "u2", email: "kunde@example.com", name: "Kunde", emailVerified: true };
    expect(await getAdmin()).toBeNull();
  });
});
