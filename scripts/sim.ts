// Simulated businesses on this machine (docs/simulering/README.md), for trying the platform the way a
// new customer would: one per industry, set up like a sign-up at app.tuli.no/start but in the local
// Postgres (PROVISION_LOCAL=1, src/lib/tenant/provision-local.ts). Only ever the local register, only
// businesses whose address starts with «sim-», and e-mail only to Tuli's own addresses.
//
//   npm run sim -- list                     The simulated businesses and where they are
//   npm run sim -- new <bransje|a,b|all>    Sets up one business per trade named (frisor, tannlege, yoga …; owner ryan+<bransje>@tuli.no)
//   npm run sim -- fill <sim-…>             Puts made-up content in it (scripts/data/eksempelbedrift.ts): products,
//                                           treatments and an article, and publishes its website. Only adds what is missing
//   npm run sim -- reset <sim-…|--all>      Removes them, with their databases
//
// The owners' password is SIM_PASSWORD in .env.local (local test businesses only).

import { eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { signups, tenants } from "@/db/platform-schema";
import { loadTenantById, platformDb, updateTenant, updateTenantSettings } from "@/lib/tenant/registry";
import { runWithTenant } from "@/lib/tenant/scope";
import { deprovision, provisionSignup, signupBySlug } from "@/lib/tenant/provision";
import { assertLocal } from "@/lib/tenant/provision-local";
import { tradeModules, tradeOf } from "@/lib/tenant/trades";
import { PLATFORM } from "@/closed/platform";
import * as example from "./data/eksempelbedrift";

/** The owner of a simulated business: ryan+<bransje>@tuli.no at Tuli, else PLATFORM_CONTACT_EMAIL */
const ownerEmail = (trade: string) => PLATFORM.sandboxInbox.replace("@", `+${trade}@`);

// One made-up business per trade in the sign-up (src/lib/tenant/trades.ts, Ryan 2026-11-29), named by the
// trade's id: «npm run sim -- new tannlege» makes sim-tannlege. Names of people and businesses are invented.
const PERSONAS: Record<string, { company: string; owner: string }> = {
  frisor: { company: "Klipp og Krøll Frisør", owner: "Fia Frisør" },
  barberer: { company: "Skjegg og Saks Barber", owner: "Bo Barber" },
  negler: { company: "Neglebaren", owner: "Nina Negl" },
  hudpleie: { company: "Glød Hudpleie", owner: "Hanna Hud" },
  vipper: { company: "Vippestudioet", owner: "Vilde Vipp" },
  massasje: { company: "Rolig Massasje", owner: "Mads Massør" },
  spa: { company: "Fjordbadstua", owner: "Bjørn Bad" },
  solstudio: { company: "Solkroken Solstudio", owner: "Siri Sol" },
  tatovering: { company: "Blekk og Nål Tatovering", owner: "Tor Tatt" },
  hudklinikk: { company: "Linde Hudklinikk", owner: "Lise Linde" },
  fysioterapeut: { company: "Bevegelse Fysioterapi", owner: "Frida Fysio" },
  kiropraktor: { company: "Ryggraden Kiropraktorklinikk", owner: "Kai Kiro" },
  tannlege: { company: "Smil Tannklinikk", owner: "Tiril Tann" },
  helseklinikk: { company: "Nærhelse Klinikk", owner: "Hedda Helse" },
  "personlig-trener": { company: "Sterk PT", owner: "Petter Trener" },
  yoga: { company: "Pust Yogastudio", owner: "Ylva Yoga" },
  kurs: { company: "Keramikkverkstedet", owner: "Kim Kurs" },
  butikk: { company: "Bea sin Butikk", owner: "Bea Butikk" },
  nettbutikk: { company: "Nora Nettbutikk", owner: "Nora Nett" },
  dyrepleie: { company: "Pels og Pote Dyrepleie", owner: "Dina Dyr" },
  fotograf: { company: "Lysglimt Foto", owner: "Fredrik Foto" },
  restaurant: { company: "Kafé Kardemomme", owner: "Rakel Rest" },
  handverker: { company: "Hammer og Vater Snekker", owner: "Hans Hammer" },
  annet: { company: "Noe Annet AS", owner: "Anne Annet" },
};

/** Adds the made-up content to a simulated business. What has the same address from before is left alone. */
async function fill(id: string) {
  const tenant = await loadTenantById(id);
  if (!tenant) throw new Error(`${id} finnes ikke. Lag den med npm run sim -- new ${id.replace(/^sim-/, "")}`);
  const added = await runWithTenant(id, async () => {
    const db = getDb();
    await db.insert(schema.brands).values(example.brands).onConflictDoNothing();
    await db.insert(schema.categories).values(example.categories).onConflictDoNothing();
    let products = 0;
    for (const { variants = [], ...product } of example.products) {
      const [row] = await db.insert(schema.products).values(product).onConflictDoNothing().returning({ id: schema.products.id });
      if (!row) continue;
      products++;
      if (variants.length) await db.insert(schema.productVariants).values(variants.map((v, position) => ({ ...v, position, productId: row.id })));
    }
    await db.insert(schema.treatmentCategories).values(example.treatmentCategories).onConflictDoNothing();
    const treatments = await db
      .insert(schema.treatments)
      .values(example.treatments.map((t, position) => ({ ...t, position })))
      .onConflictDoNothing()
      .returning({ id: schema.treatments.id });
    const articles = await db
      .insert(schema.articles)
      .values(example.articles.map((a) => ({ ...a, published: true, publishedAt: new Date() })))
      .onConflictDoNothing()
      .returning({ id: schema.articles.id });
    return { products, treatments: treatments.length, articles: articles.length };
  });
  // «test»: never billed, so the website is open without a card (src/lib/billing/rules.ts)
  await updateTenantSettings(id, { ...example.contact, test: true });
  await updateTenant(id, { sitePublished: true, modules: { ...tenant.modules, pages: true, shop: true, giftCards: true, treatments: true, blog: true } });
  console.log(`${id}: la til ${added.products} produkter, ${added.treatments} behandlinger og ${added.articles} artikkel. http://${id}.localhost:3000`);
}

async function main() {
  process.loadEnvFile(".env.local");
  process.env.PROVISION_LOCAL = "1";
  assertLocal();
  const [command, arg] = process.argv.slice(2);
  const db = platformDb();

  if (command === "list") {
    const rows = await db.select({ id: tenants.id, plan: tenants.plan, published: tenants.sitePublished, modules: tenants.modules }).from(tenants).where(like(tenants.id, "sim-%"));
    for (const r of rows) console.log(`${r.id}\t${r.plan}\t${r.published ? "publisert" : "ikke publisert"}\thttp://${r.id}.localhost:3000/admin\t${Object.keys(r.modules).filter((k) => r.modules[k as keyof typeof r.modules]).join(", ")}`);
    if (!rows.length) console.log("Ingen simulerte bedrifter. npm run sim -- new all");
    return;
  }

  if (command === "new") {
    const password = process.env.SIM_PASSWORD;
    if (!password || password.length < 10) throw new Error("Legg SIM_PASSWORD (minst 10 tegn) i .env.local");
    // One, several with commas («tannlege,yoga»), or all
    const names = arg === "all" ? Object.keys(PERSONAS) : (arg ?? "").split(",").filter(Boolean);
    if (!names.length) throw new Error(`Velg ${Object.keys(PERSONAS).join(", ")} eller all.`);
    for (const name of names) {
      const p = PERSONAS[name];
      const trade = tradeOf(name);
      if (!p || !trade) throw new Error(`Ukjent: ${name}. Velg ${Object.keys(PERSONAS).join(", ")} eller all.`);
      const slug = `sim-${name}`;
      let s = await signupBySlug(slug);
      if (!s) {
        const now = new Date();
        [s] = await db
          .insert(signups)
          .values({ slug, companyName: p.company, ownerEmail: ownerEmail(name), ownerName: p.owner, industry: trade.id, modules: tradeModules(trade), emailVerifiedAt: now, acceptedTermsAt: now, ip: "sim" })
          .returning();
      }
      const state = await provisionSignup(s.id, { password });
      console.log(`${slug}: ${state}. http://${slug}.localhost:3000/admin (${ownerEmail(name)})`);
    }
    return;
  }

  if (command === "fill") {
    if (!arg?.startsWith("sim-")) throw new Error("Bare bedrifter som heter sim-… kan fylles herfra");
    await fill(arg);
    return;
  }

  if (command === "reset") {
    const ids = arg === "--all" ? (await db.select({ id: tenants.id }).from(tenants).where(like(tenants.id, "sim-%"))).map((r) => r.id) : [arg];
    for (const id of ids) {
      if (!id?.startsWith("sim-")) throw new Error("Bare bedrifter som heter sim-… slettes herfra");
      await deprovision(id);
      await db.delete(signups).where(eq(signups.slug, id));
      console.log(`${id} er slettet.`);
    }
    return;
  }

  console.log(`Bruk: npm run sim -- list | new <bransje[,bransje]|all> | fill <sim-…> | reset <sim-…|--all>\nBransjer: ${Object.keys(PERSONAS).join(", ")}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
