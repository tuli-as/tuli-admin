import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Tenant } from "./registry";

// That the content is not in the answers is checked against the running platform: npm run stengt:prov.

let tenant: Tenant;
let preview = false;
vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <F>(f: F) => f }));
vi.mock("./context", () => ({ getTenant: async () => tenant }));
vi.mock("./preview", () => ({ isSitePreview: async () => preview }));
// A subscription that every business it bills has left unpaid (src/lib/live/define.ts)
vi.mock("@/closed/subscription", () => ({ SUBSCRIPTION: { isLive: (t: Tenant) => t.createdVia === "manuell" } }));

const { closedToVisitor, visitorMetadata, visitorPage } = await import("./visitors");
const { siteStatus } = await import("./site-status");

const make = (over: Partial<Tenant> = {}) => ({ sitePublished: true, createdVia: "manuell", settings: {}, ...over }) as unknown as Tenant;
const unpublished = make({ sitePublished: false });
// Signed up itself, and has no subscription that pays
const unpaid = make({ createdVia: "registrering" });

beforeEach(() => {
  preview = false;
});

describe("siteStatus", () => {
  it("is open when published and live, and says why when it is not", () => {
    expect(siteStatus(make())).toBe("apen");
    expect(siteStatus(unpublished)).toBe("upublisert");
    expect(siteStatus(unpaid)).toBe("stengt");
    expect(siteStatus(make({ createdVia: "registrering", sitePublished: false }))).toBe("upublisert");
  });
});

describe("a public page", () => {
  const page = vi.fn(async (props: { slug: string }) => `innhold ${props.slug}`);
  const metadata = vi.fn(async (props: { slug: string }) => ({ title: props.slug }));
  const parent = {} as never;

  beforeEach(() => {
    page.mockClear();
    metadata.mockClear();
  });

  it("is made as before when the website is open", async () => {
    tenant = make();
    expect(await visitorPage(page)({ slug: "krem" })).toBe("innhold krem");
    expect(await visitorMetadata(metadata)({ slug: "krem" }, parent)).toEqual({ title: "krem" });
  });

  it("is not made at all when the website is not published, or closed", async () => {
    for (const t of [unpublished, unpaid]) {
      tenant = t;
      expect(await visitorPage(page)({ slug: "krem" })).toBeNull();
      expect(await visitorMetadata(metadata)({ slug: "krem" }, parent)).toEqual({});
    }
    expect(page).not.toHaveBeenCalled();
    expect(metadata).not.toHaveBeenCalled();
  });

  it("is shown to the owner in the preview before it is published, but not when it is closed for want of payment", async () => {
    preview = true;
    tenant = unpublished;
    expect(await closedToVisitor()).toBe(false);
    tenant = unpaid;
    expect(await closedToVisitor()).toBe(true);
  });
});

describe("every public page", () => {
  const ROOT = "src/app/sites/[tenant]";
  /** No content of the business: a form only for someone with its secret address, and pages that only send the customer on */
  const EXCEPT = ["(shop)/skjema/[id]/page.tsx", "(shop)/konto/videre/page.tsx", "(shop)/kasse/page.tsx"];
  const files = readdirSync(ROOT, { recursive: true, encoding: "utf8" });

  it("goes through visitorPage, and its title through visitorMetadata", () => {
    const pages = files.filter((f) => f.endsWith("page.tsx") && !EXCEPT.includes(f));
    expect(pages.length).toBeGreaterThan(30);
    const missing = pages.filter((f) => {
      const code = readFileSync(`${ROOT}/${f}`, "utf8");
      const titled = /generateMetadata/.test(code);
      return !/^export default visitorPage\(/m.test(code) || (titled && !/^export const generateMetadata = visitorMetadata\(/m.test(code));
    });
    expect(missing).toEqual([]);
  });

  it("has no menu or footer around it, or in its 404 page, before closedToVisitor is asked", () => {
    for (const f of ["layout.tsx", "not-found.tsx", "(shop)/layout.tsx"]) expect(readFileSync(`${ROOT}/${f}`, "utf8")).toContain("await closedToVisitor()");
  });
});
