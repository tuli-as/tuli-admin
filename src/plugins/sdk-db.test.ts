import { describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgSchema, pgTable, text } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";

// Sikkerhetsgjennomgangen 2026-12-16, funn 6: tilgangen «data» er pluginens egne tabeller, også mens den kjører

vi.mock("server-only", () => ({}));
vi.mock("@/db", async () => {
  const s = await import("@/db/schema");
  const fake = drizzle.mock({ schema: s });
  return { schema: s, getDb: () => fake };
});
const { assertOwnTable, db } = await import("@/plugin-sdk/db");
const own = pgTable("gjestebok_hilsener", { id: text("id"), navn: text("navn") });

describe("db() i SDK-en", () => {
  it("godtar pluginens egne tabeller", () => {
    expect(() => assertOwnTable(own)).not.toThrow();
  });

  it("stopper kjernens tabeller, andre skjemaer og SQL som tekst", () => {
    expect(() => assertOwnTable(schema.adminUsers)).toThrow(/En plugin/);
    expect(() => assertOwnTable(schema.orders)).toThrow(/En plugin/);
    // En plugin som lager sin egen kopi av en av kjernens tabeller
    expect(() => assertOwnTable(pgTable("admin_users", { email: text("email") }))).toThrow(/En plugin/);
    expect(() => assertOwnTable(pgSchema("neon_auth").table("session", { token: text("token") }))).toThrow(/En plugin/);
    expect(() => assertOwnTable(sql`admin_users`)).toThrow(/En plugin/);
  });

  it("bygger spørringer mot egne tabeller som før", () => {
    expect(db().select().from(own).where(eq(own.navn, "a")).toSQL().sql).toContain('"gjestebok_hilsener"');
    expect(db().update(own).set({ navn: "b" }).where(eq(own.id, "1")).toSQL().sql).toContain("update");
    expect(db().delete(own).toSQL().sql).toContain("delete");
    expect(db().insert(own).values({ id: "1", navn: "a" }).toSQL().sql).toContain("insert");
    const sub = db().select({ id: own.id }).from(own).as("s");
    expect(db().select().from(own).innerJoin(sub, eq(sub.id, own.id)).toSQL().sql).toContain("inner join");
  });

  it("stopper kjernens tabeller i from, koblinger, insert, update og delete", () => {
    expect(() => db().select().from(schema.adminUsers)).toThrow(/En plugin/);
    expect(() => db().select().from(own).leftJoin(schema.adminUsers, eq(own.id, own.id))).toThrow(/En plugin/);
    expect(() => db().select().from(own).innerJoin(sub(), eq(own.id, own.id)).leftJoin(schema.adminUsers, eq(own.id, own.id))).toThrow(/En plugin/);
    expect(() => db().update(own).set({ navn: "x" }).from(schema.adminUsers)).toThrow(/En plugin/);
    expect(() => db().insert(schema.adminUsers)).toThrow(/En plugin/);
    expect(() => db().update(schema.adminUsers)).toThrow(/En plugin/);
    expect(() => db().delete(schema.orders)).toThrow(/En plugin/);
  });
});

const sub = () => db().select({ id: own.id }).from(own).as("s");
