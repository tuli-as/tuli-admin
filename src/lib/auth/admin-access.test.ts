import { describe, expect, it, vi } from "vitest";

// Sikkerhetsgjennomgangen 2026-12-16, funn 15: når rollen ikke kan leses, gir det ingen tilgang, ikke «admin»

const db = vi.hoisted(() => ({ fail: false }));
vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("@/db", () => ({
  schema: { adminUsers: { role: "role", areas: "areas", email: "email" } },
  getDb: () => ({
    select: () => ({
      // The list of admins loads; the role of one of them is what fails
      from: () =>
        Object.assign(Promise.resolve([{ email: "ansatt@example.com" }]), {
          where: async () => {
            if (db.fail) throw new Error("databasen sover");
            return [{ role: "nettside", areas: null }];
          },
        }),
    }),
  }),
  hasDatabase: () => true,
}));
vi.mock("./owners", () => ({ ownerEmails: async () => ["eier@example.com"], platformAdminEmails: () => [] }));

const { accessForEmail } = await import("./admin-access");

describe("the role of an admin", () => {
  it("is the role saved for them", async () => {
    expect(await accessForEmail("ansatt@example.com")).toMatchObject({ role: "nettside" });
  });

  it("is no access when the database cannot answer", async () => {
    db.fail = true;
    expect(await accessForEmail("ansatt@example.com")).toBeNull();
    db.fail = false;
  });
});
