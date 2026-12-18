import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ where: null as unknown, taken: false }));
vi.mock("server-only", () => ({}));
vi.mock("./registry", () => ({ platformDb: () => ({ select: () => ({ from: () => ({ where: async (w: unknown) => ((s.where = w), s.taken ? [{ id: "fjell" }] : []) }) }) }) }));
const { companyFromRegister } = await import("./company");

const answer = (body: unknown, status = 200) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));
beforeEach(() => void Object.assign(s, { where: null, taken: false }));
afterEach(() => vi.unstubAllGlobals());

describe("a business from Enhetsregisteret", () => {
  it("gives the name and address as people write them", async () => {
    answer({ navn: "FJELLHUD AS", forretningsadresse: { adresse: ["Storgata 1"], postnummer: "0150", poststed: "OSLO" }, organisasjonsform: { beskrivelse: "Aksjeselskap" } });
    expect(await companyFromRegister("974 760 673")).toEqual({ company: { orgNumber: "974760673", name: "Fjellhud AS", address: "Storgata 1, 0150 Oslo", form: "Aksjeselskap" } });
  });

  it("refuses one that is here already, also when its number is written with spaces", async () => {
    answer({ navn: "FJELLHUD AS" });
    s.taken = true;
    expect(await companyFromRegister("974760673")).toHaveProperty("error", expect.stringContaining("allerede en konto"));
    // The pattern as the database gets it: everything but digits is taken out before the numbers are compared
    const { sql } = new PgDialect().sqlToQuery(s.where as SQL);
    const pattern = /regexp_replace\(.+?, '(.+?)', '', 'g'\)/.exec(sql)?.[1] ?? "";
    expect("974 760 673".replace(new RegExp(pattern, "g"), "")).toBe("974760673");
  });

  it("refuses one that is not active, and a number that is wrong", async () => {
    answer({ navn: "FJELLHUD AS", konkurs: true });
    expect(await companyFromRegister("974760673")).toHaveProperty("error", "Bedriften er ikke aktiv i Enhetsregisteret.");
    expect(await companyFromRegister("974760674")).toHaveProperty("error", expect.stringContaining("stemmer ikke"));
    expect(s.where).toBeNull();
  });
});
