import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createProject, enableAuth, neonRequest, pooledUrl } from "./neon-api";
import { initialSettings, onlySelfServe, suggestedModules } from "./industry";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Neon's API", () => {
  beforeEach(() => {
    process.env.NEON_API_KEY = "test-key";
  });
  afterEach(() => {
    delete process.env.NEON_API_KEY;
  });

  it("tries again while Neon answers 423, and sends the key", async () => {
    const calls: RequestInit[] = [];
    let n = 0;
    const fetcher = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return ++n < 3 ? json(423, { message: "locked" }) : json(200, { ok: true });
    }) as unknown as typeof fetch;
    expect(await neonRequest("GET", "/x", undefined, { fetcher })).toEqual({ ok: true });
    expect(n).toBe(3);
    expect((calls[0].headers as Record<string, string>).Authorization).toBe("Bearer test-key");
  });

  it("gives Neon's message on an error, without the request", async () => {
    const fetcher = (async () => json(400, { message: "bad region" })) as unknown as typeof fetch;
    await expect(neonRequest("POST", "/projects?x=1", { secret: "postgres://u:p@h/db" }, { fetcher })).rejects.toThrow("Neon POST /projects: 400 bad region");
  });

  it("makes a project in Frankfurt and uses the pooler for the app", async () => {
    let body: unknown;
    const fetcher = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return json(201, {
        project: { id: "p1" },
        branch: { id: "b1" },
        connection_uris: [{ connection_uri: "postgresql://u:p@ep-a.eu-central-1.aws.neon.tech/neondb?sslmode=require", connection_parameters: { host: "ep-a.eu-central-1.aws.neon.tech", pooler_host: "ep-a-pooler.eu-central-1.aws.neon.tech" } }],
      });
    }) as unknown as typeof fetch;
    const p = await createProject("tuli-linde", { fetcher });
    expect(body).toEqual({ project: { name: "tuli-linde", region_id: "aws-eu-central-1", pg_version: 17 } });
    expect(p).toMatchObject({ projectId: "p1", branchId: "b1", databaseUrl: "postgresql://u:p@ep-a-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require" });
  });

  it("reads Neon Auth when it is on already", async () => {
    const fetcher = (async (_url: string, init: RequestInit) =>
      init.method === "POST" ? json(409, { message: "already enabled" }) : json(200, { base_url: "https://ep-a.neonauth.eu-central-1.aws.neon.tech/neondb/auth", jwks_url: "j" })) as unknown as typeof fetch;
    expect(await enableAuth("p1", "b1", { fetcher })).toEqual({ baseUrl: "https://ep-a.neonauth.eu-central-1.aws.neon.tech/neondb/auth", jwksUrl: "j" });
  });

  it("swaps only the host for the pooler", () => {
    expect(pooledUrl("postgresql://u:p@h1/db", "h1", "h1-pooler")).toBe("postgresql://u:p@h1-pooler/db");
  });
});

describe("modules and settings for a new business", () => {
  it("suggests modules by industry", () => {
    expect(suggestedModules("klinikk")).toEqual({ pages: true, booking: true, treatments: true, giftCards: true, campaigns: true });
    expect(suggestedModules("nettbutikk").shop).toBe(true);
    expect(suggestedModules("annet")).toEqual({ pages: true, courses: true });
    expect(suggestedModules("salong")).toEqual(suggestedModules("klinikk"));
  });

  it("never lets a business switch on kasse, journal or another business's own modules", () => {
    expect(onlySelfServe({ shop: true, kasse: true, journal: true, instagram: true, booking: false, blog: "true" })).toEqual({ shop: true });
  });

  it("starts with the address, the company and Stripe Connect allowed", () => {
    const s = initialSettings({ siteUrl: "https://linde.tuli.no", companyName: "Linde Hudstudio AS", orgNumber: "999999999", address: "Storgata 1", email: "eier@linde.no", industry: "klinikk" });
    expect(s).toMatchObject({ siteUrl: "https://linde.tuli.no", companyName: "Linde Hudstudio AS", stripeConnectAllowed: true, email: "eier@linde.no" });
  });
});

describe("where a new website starts", () => {
  it("has the industry's colour and a line with the town, and no title (Kom i gang asks for it)", async () => {
    const { STARTER } = await import("./industry");
    const s = initialSettings({ siteUrl: "https://klipp.tuli.no", companyName: "Klipp AS", orgNumber: "", address: "Storgata 1, 0155 Oslo", email: "eier@klipp.no", industry: "salong" });
    expect(s.brand?.themeColor).toBe(STARTER.salong.color);
    expect(s.content?.hero?.text).toBe("I Oslo. Bestill time på nett, når det passer deg.");
    expect(s.content?.hero?.title).toBeUndefined();
    expect(initialSettings({ siteUrl: "https://n.tuli.no", companyName: "N", orgNumber: "", address: "", email: "e@n.no", industry: "nettbutikk" }).content?.hero?.text).toBe("Handle hos oss på nett.");
  });
});
