import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assertLocal, localDatabaseName, provisionLocally } = await import("./provision-local");

describe("local sign-ups", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never runs on Vercel, in production or with a register that is not local", () => {
    vi.stubEnv("PROVISION_LOCAL", "1");
    vi.stubEnv("PLATFORM_DATABASE_URL", "postgres://u@localhost:5432/plattform_dev");
    vi.stubEnv("NODE_ENV", "development");
    expect(provisionLocally()).toBe(true);
    vi.stubEnv("VERCEL", "1");
    expect(() => assertLocal()).toThrow();
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("PLATFORM_DATABASE_URL", "postgres://u:p@ep-x.eu-central-1.aws.neon.tech/neondb");
    expect(() => provisionLocally()).toThrow();
    vi.stubEnv("PLATFORM_DATABASE_URL", "postgres://u@localhost:5432/plattform_dev");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => provisionLocally()).toThrow();
    vi.stubEnv("PROVISION_LOCAL", "");
    expect(provisionLocally()).toBe(false);
  });

  it("names the database from the address", () => {
    expect(localDatabaseName("sim-frisor")).toBe("tuli_sim_frisor_dev");
    expect(() => localDatabaseName("a; drop")).toThrow();
  });
});
