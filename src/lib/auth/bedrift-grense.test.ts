import { describe, expect, it, vi } from "vitest";

// Sikkerhetsgjennomgangen 2026-12-16: password login from the platform's own forms runs auth.api directly, which
// skips Better Auth's limit. asTenantAuth counts the tries per e-mail in the same store.

vi.mock("server-only", () => ({}));
vi.mock("@/db/connect", () => ({ connect: () => ({}) }));
vi.mock("@/lib/tenant/secrets", () => ({ getSecret: async () => null }));

const { asTenantAuth, PASSWORD_LIMIT } = await import("./bedrift");

function fakeAuth(enabled: boolean) {
  const counts = new Map<string, number>();
  const signInEmail = vi.fn(async () => ({ user: { emailVerified: true } }));
  const auth = {
    options: {
      rateLimit: {
        enabled,
        customStorage: {
          consume: async (key: string, rule: { window: number; max: number }) => {
            const n = (counts.get(key) ?? 0) + 1;
            counts.set(key, n);
            return n <= rule.max ? { allowed: true, retryAfter: null } : { allowed: false, retryAfter: rule.window };
          },
        },
      },
    },
    api: { signInEmail, signUpEmail: signInEmail },
  };
  return { tenant: asTenantAuth(auth as never, async () => new Headers()), signInEmail };
}

describe("password tries from the forms", () => {
  it("stop after the limit for one e-mail, without asking Better Auth", async () => {
    const { tenant, signInEmail } = fakeAuth(true);
    for (let i = 0; i < PASSWORD_LIMIT.max; i++) expect((await tenant.signIn.email({ email: "Eier@Linde.no", password: "feil" })).error).toBeUndefined();
    const stopped = await tenant.signIn.email({ email: "eier@linde.no", password: "riktig" });
    expect(stopped.error?.status).toBe(429);
    expect(signInEmail).toHaveBeenCalledTimes(PASSWORD_LIMIT.max);
    // Another address is counted on its own
    expect((await tenant.signIn.email({ email: "ansatt@linde.no", password: "x" })).error).toBeUndefined();
  });

  it("are not counted where Better Auth's limit is off (local development)", async () => {
    const { tenant } = fakeAuth(false);
    for (let i = 0; i < PASSWORD_LIMIT.max + 3; i++) expect((await tenant.signIn.email({ email: "eier@linde.no", password: "x" })).error).toBeUndefined();
  });
});
