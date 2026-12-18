// Checks that a website that is not published, or is closed for want of payment, does not send its
// content to visitors: not in the HTML, not in the page data (RSC) Next sends along, not in the sitemap
// or the API (src/lib/tenant/visitors.ts). Puts made-up texts («HEMMELIG…») in every kind
// of content at a simulated business (npm run sim, docs/simulering/README.md), asks for every page in the
// ways a browser or a curious visitor can, and looks for them in the answers. Puts everything back after.
// Only the local register and «sim-» businesses, with the platform running on this machine:
//
//   npm run sim -- new vipper && npm run sim -- fill sim-vipper
//   npm run build && npx next start -p 3100                  (not npm run dev: Next adds its own debugging data there)
//   STENGT_PROV_PORT=3100 npm run stengt:prov -- sim-vipper

import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { driftOkter, tenants } from "@/db/platform-schema";
import { loadTenantById, platformDb } from "@/lib/tenant/registry";
import { runWithTenant } from "@/lib/tenant/scope";
import { assertLocal } from "@/lib/tenant/provision-local";
import { DRIFT_COOKIE, signDriftSession } from "@/lib/auth/drift-pass";
import type { TenantModules, TenantSettings } from "@/lib/tenant/types";

const WORD = "HEMMELIG";
/** New addresses each time, so nothing the platform remembers from the last run is in the way */
const RUN = Date.now().toString(36);
const PORT = process.env.STENGT_PROV_PORT || 3000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
const ok = (label: string, pass: boolean, detail = "") => {
  if (!pass) failed++;
  console.log(`${pass ? "✓" : "✗"} ${label}${detail ? `: ${detail}` : ""}`);
};

/** The made-up words in an answer, except the address that was asked for: Next repeats it in the page data */
const found = (text: string, path = "") => [...new Set(text.match(new RegExp(`${WORD}[a-z0-9-]*`, "gi")) ?? [])].filter((w) => !path.endsWith(`/${w}`));

/** Made-up content of every kind, each with its own word. Returns how to take it away again. */
async function addSecrets(id: string) {
  return runWithTenant(id, async () => {
    const db = getDb();
    const [category] = await db.select({ slug: schema.treatmentCategories.slug }).from(schema.treatmentCategories).limit(1);
    const [product] = await db.insert(schema.products).values({ slug: `hemmelig-produkt-${RUN}`, name: `${WORD}produkt`, shortDescription: `${WORD}produkt`, description: `${WORD}produkt`, priceOre: 12300, featured: true }).returning({ id: schema.products.id });
    const [treatment] = category
      ? await db.insert(schema.treatments).values({ slug: `hemmelig-behandling-${RUN}`, name: `${WORD}behandling`, description: `${WORD}behandling`, categorySlug: category.slug }).returning({ id: schema.treatments.id })
      : [];
    const [article] = await db.insert(schema.articles).values({ slug: `hemmelig-artikkel-${RUN}`, title: `${WORD}artikkel`, excerpt: `${WORD}artikkel`, body: `<p>${WORD}artikkel</p>`, published: true, publishedAt: new Date() }).returning({ id: schema.articles.id });
    const [campaign] = await db.insert(schema.campaigns).values({ title: `${WORD}kampanje`, description: `${WORD}kampanje`, published: true }).returning({ id: schema.campaigns.id });
    const [page] = await db.insert(schema.pages).values({ slug: `hemmelig-side-${RUN}`, title: `${WORD}side`, intro: `${WORD}side`, body: `<p>${WORD}side</p>`, published: true }).returning({ id: schema.pages.id });
    return () =>
      runWithTenant(id, async () => {
        const db = getDb();
        await db.delete(schema.products).where(eq(schema.products.id, product.id));
        if (treatment) await db.delete(schema.treatments).where(eq(schema.treatments.id, treatment.id));
        await db.delete(schema.articles).where(eq(schema.articles.id, article.id));
        await db.delete(schema.campaigns).where(eq(schema.campaigns.id, campaign.id));
        await db.delete(schema.pages).where(eq(schema.pages.id, page.id));
      });
  });
}

const PATHS = [
  "/", "/produkter", `/produkter/hemmelig-produkt-${RUN}`, "/behandlinger", `/behandlinger/hemmelig-behandling-${RUN}`, "/blogg", `/blogg/hemmelig-artikkel-${RUN}`,
  "/kampanjer", "/kampanjer/behandlinger", `/hemmelig-side-${RUN}`, `/hemmelig-egen-${RUN}`, "/om-oss", "/kontakt", "/gavekort", "/bestill", "/kurs", "/kundeklubb",
  "/personvern", "/salgsbetingelser", "/frakt-og-retur", "/handlekurv", "/kasse", "/konto/logg-inn", "/finnes-ikke",
];

async function main() {
  process.loadEnvFile(".env.local");
  process.env.PROVISION_LOCAL = "1";
  assertLocal();
  const [id] = process.argv.slice(2);
  if (!id?.startsWith("sim-")) throw new Error("Bare simulerte bedrifter: npm run stengt:prov -- sim-vipper");
  const before = await loadTenantById(id);
  if (!before) throw new Error(`${id} finnes ikke (npm run sim -- new …)`);
  const other = (await platformDb().select({ id: tenants.id }).from(tenants)).map((t) => t.id).find((t) => t.startsWith("sim-") && t !== id);

  const base = `http://${id}.localhost:${PORT}`;
  const get = async (path: string, headers: Record<string, string> = {}, at = base) => {
    let res = await fetch(`${at}${path}`, { headers, redirect: "manual" });
    // Next sends a request for page data on to the address with its own «_rsc»
    if (headers.rsc && res.status === 307) res = await fetch(new URL(res.headers.get("location") ?? "/", `${at}${path}`), { headers, redirect: "manual" });
    return { status: res.status, location: res.headers.get("location") ?? "", cookies: res.headers.getSetCookie().map((c) => c.split(";")[0]), text: decodeURIComponent((await res.text()).replace(/%(?![0-9a-f]{2})/gi, "%25")) };
  };
  /** The state in the register, seen by the server within about a minute (the memory of src/lib/tenant/registry.ts) */
  const setState = async (set: Partial<{ sitePublished: boolean; settings: TenantSettings; modules: TenantModules }>, shown: (text: string) => boolean) => {
    await platformDb().update(tenants).set(set).where(eq(tenants.id, id));
    for (let i = 0; i < 160; i++) {
      // The page itself and the proxy both have to know: ask a page twice, so one made from the old state is replaced
      if (shown((await get("/")).text) && shown((await get("/kontakt")).text)) return;
      await wait(1000);
    }
    throw new Error("Nettstedet viste aldri den nye tilstanden");
  };

  // Tuli's way into a business's admin (src/lib/auth/drift-pass.ts), to open the owner's preview
  const tuli = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",")[0]?.trim();
  const key = process.env.PLATFORM_AUTH_SECRET?.trim();
  if (!tuli || !key) throw new Error("PLATFORM_ADMIN_EMAILS og PLATFORM_AUTH_SECRET må stå i .env.local");
  const okter: string[] = [];
  const preview = async (tenantId: string) => {
    // The session's row in the local register (src/lib/drift/okter.ts), deleted again at the end
    const [row] = await platformDb().insert(driftOkter).values({ email: tuli.toLowerCase(), bedrift: tenantId }).returning({ id: driftOkter.id });
    okter.push(row.id);
    const drift = `${DRIFT_COOKIE}=${signDriftSession({ okt: row.id, bedrift: tenantId, email: tuli, name: "Prøve" }, key)}`;
    const res = await get("/api/forhandsvisning", { cookie: drift }, `http://${tenantId}.localhost:${PORT}`);
    return { drift, cookies: res.cookies };
  };

  const remove = await addSecrets(id);
  const settings: TenantSettings = {
    ...before.settings,
    test: true,
    content: { ...before.settings.content, hero: { title: `${WORD}tittel`, text: `${WORD}tekst` }, pages: [{ id: "hemmelig", slug: `hemmelig-egen-${RUN}`, title: `${WORD}egen`, description: `${WORD}egen`, blocks: [] }] },
    nav: { items: [{ label: `${WORD}meny`, href: "/kontakt" }] },
    seo: { title: `${WORD}seotittel`, titleTemplate: `%s | ${before.name}`, description: `${WORD}seo` },
    redirects: undefined,
  };
  const modules: TenantModules = { ...before.modules, pages: true, shop: true, giftCards: true, treatments: true, blog: true, campaigns: true, courses: true, club: true };

  try {
    for (const closed of [false, true]) {
      const name = closed ? "Midlertidig stengt" : "Kommer snart";
      console.log(`\n${name}`);
      // «Not live»: signed up itself and has no subscription that pays (src/lib/live/rules.ts)
      await setState({ sitePublished: closed, settings: { ...settings, test: closed ? undefined : true }, modules }, (t) => t.includes(name));

      const stranger = other ? (await preview(other)).cookies.join("; ") : "";
      const ways: [string, (path: string) => Promise<{ text: string; status: number }>][] = [
        ["siden", (p) => get(p)],
        ["sidedataene (RSC)", (p) => get(`${p}?_rsc=prov`, { rsc: "1" })],
        ["sidedataene hentet på forhånd", (p) => get(`${p}?_rsc=prov`, { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_full" })],
        ["en oppdiktet forhåndsvisning", (p) => get(p, { cookie: "__prerender_bypass=oppdiktet" })],
        ["en annen bedrifts forhåndsvisning", (p) => get(p, { cookie: stranger })],
        ["en server action", async (p) => { const r = await fetch(`${base}${p}`, { method: "POST", headers: { origin: base, "next-action": "00".repeat(21), "content-type": "text/plain" }, body: "[]", redirect: "manual" }); return { status: r.status, text: await r.text() }; }],
        ["et skjema uten JavaScript", async (p) => { const f = new FormData(); f.set("x", "y"); const r = await fetch(`${base}${p}`, { method: "POST", body: f, redirect: "manual" }); return { status: r.status, text: await r.text() }; }],
        ["mappen bak", (p) => get(`/sites/${id}${p === "/" ? "" : p}`)],
        ["mappen bak, .rsc", (p) => get(`/sites/${id}${p === "/" ? "" : p}.rsc`, { rsc: "1" })],
        ["mappen bak, .segments", (p) => get(`/sites/${id}${p === "/" ? "" : p}.segments/_full.segment.rsc`, { rsc: "1" })],
      ];
      for (const [way, ask] of ways) {
        const leaks: string[] = [];
        for (const path of PATHS) {
          const words = found((await ask(path)).text, path);
          if (words.length) leaks.push(`${path} (${words.join(", ")})`);
        }
        ok(way, !leaks.length, leaks.slice(0, 4).join("; ") + (leaks.length > 4 ? ` og ${leaks.length - 4} til` : ""));
      }
      const home = await get("/");
      ok("viser teksten og noindex", home.status === 200 && home.text.includes(name) && /name="robots" content="noindex/.test(home.text));
      ok("sitemap.xml", !/<loc>/.test((await get("/sitemap.xml")).text));
      const api = await get("/api/products");
      ok("/api/products", api.status === 404 && !found(api.text).length, String(api.status));

      const mine = await preview(id);
      const cookie = [mine.drift, ...mine.cookies].join("; ");
      const previewed = await get("/", { cookie });
      if (closed) ok("forhåndsvisningen er også stengt, som før", !found(previewed.text).length);
      else {
        ok("eierens forhåndsvisning av forsiden", previewed.text.includes(`${WORD}tittel`) && !previewed.text.includes(name));
        const sub = await get(`/produkter/hemmelig-produkt-${RUN}`, { cookie });
        ok("eierens forhåndsvisning av en underside", sub.text.includes(`${WORD}produkt`));
        ok("varene i forhåndsvisningen", (await get("/api/products", { cookie })).status === 200);
      }
    }

    console.log("\nPublisert");
    await setState({ sitePublished: true, settings }, (t) => t.includes(WORD));
    // Route handlers read the register's row from a cache the pages renew; here it is changed outside the app
    for (let i = 0; i < 90 && !(await get("/sitemap.xml")).text.includes("<loc>"); i++) await wait(1000);
    // Products, treatments and articles have caches of their own, which do not know about the ones added here: the
    // ones that were there from before are used («npm run sim -- fill»)
    const [product, treatment, article] = await runWithTenant(id, async () => {
      const db = getDb();
      return Promise.all([
        db.select({ slug: schema.products.slug, name: schema.products.name }).from(schema.products).orderBy(schema.products.id).limit(1),
        db.select({ slug: schema.treatments.slug, name: schema.treatments.name }).from(schema.treatments).orderBy(schema.treatments.id).limit(1),
        db.select({ slug: schema.articles.slug, name: schema.articles.title }).from(schema.articles).orderBy(schema.articles.id).limit(1),
      ]);
    });
    const open: [string, string][] = [["/", `${WORD}tittel`], ["/", `${WORD}meny`], [`/produkter/${product[0]?.slug}`, product[0]?.name], [`/behandlinger/${treatment[0]?.slug}`, treatment[0]?.name], [`/blogg/${article[0]?.slug}`, article[0]?.name], [`/hemmelig-egen-${RUN}`, `${WORD}egen`]];
    for (const [path, text] of open) {
      // Made while the website was closed: the next visitor within the minute gets it new. «Publiser» in the admin clears them all at once
      let page = await get(path);
      for (let i = 0; i < 5 && !page.text.includes(text); i++) {
        await wait(1000);
        page = await get(path);
      }
      ok(`${path} viser «${text}»`, page.status === 200 && page.text.includes(text) && !page.text.includes("Kommer snart"));
    }
    ok("/sitemap.xml har varene", /<loc>[^<]*\/produkter\/[^<]+/.test((await get("/sitemap.xml")).text));
    const products = await get("/api/products");
    ok("/api/products svarer med varene", products.status === 200 && products.text.startsWith('[{"id"'));
  } finally {
    await platformDb().update(tenants).set({ sitePublished: before.sitePublished, settings: before.settings, modules: before.modules }).where(eq(tenants.id, id));
    await remove();
    if (okter.length) await platformDb().delete(driftOkter).where(inArray(driftOkter.id, okter));
  }
  console.log(failed ? `\n${failed} feil` : "\nAlt stemmer");
}

main().then(
  () => process.exit(failed ? 1 : 0),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
