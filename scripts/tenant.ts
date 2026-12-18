// The business register from the command line. Reads PLATFORM_DATABASE_URL and
// PLATFORM_SECRET_KEY from .env.local (the local register), or from .env.platform.local with
// `npm run tenant:prod` (the register in production).
//
//   npm run tenant -- list                           (npm run tenant:prod -- list for production)
//   npm run tenant -- add <id> "<navn>" <domene,…>   A business with empty settings (for testing)
//   npm run tenant -- domains <id> <domene,…>        Replace the domains of a business
//   npm run tenant -- status <id> active|paused      Production serves active businesses only
//   npm run tenant -- modules <id> [+shop,-blog,…]   Show the modules, or switch them on (+) or off (-)
//   npm run tenant -- secrets <id>                   Names of its keys, never the values
//   npm run tenant -- set-secret <id> <KEY>          Asks for the value without showing it
//   npm run tenant -- delete-secret <id> <KEY>
//   npm run tenant -- gen-secret <id> <KEY>          32 random bytes (base64), stored without being shown
//   npm run tenant -- print-secret <id> JOURNAL_KEY  For the offline copy of the journal key, only in your own terminal
//   npm run tenant -- set-theme <id> standard       The site is made of the template's sections, so the business can edit it
//                                                    itself in the builder when it has the self-serve admin (admin-mode.ts)
//   npm run tenant -- redirects <id> [fil.json]     Show the old addresses it sends on, or replace them all with the list in
//                                                    the file: [{ "from": "/gammel", "to": "/ny" }] (src/lib/tenant/redirects.ts)
//   npm run tenant -- content <id>                  How many treatments and articles its database has (only counts)
//   npm run tenant -- copy <id>                     Its own texts (settings.copy), key and text
//   npm run tenant -- copy <id> --fjern <nøkkel,…>  Shows what would be removed; with --ja the texts are removed and the
//                                                    site uses the standard text again (or, for samtykke.tekst on Luftig,
//                                                    no consent box when there is no Google Analytics)
//   npm run tenant -- set-auth <id> neon|tuli        Who runs the login: the business's Neon Auth, or the platform's
//   npm run tenant -- email-domain <id> on|off       Its own sender domain (EMAIL_FROM) is verified in Tuli's Resend, or not (docs/epost.md)
//                                                    Better Auth with Google through Tuli-konto (src/lib/auth/bedrift.ts)
//   npm run tenant -- provision <slug> "<firma>" <orgnr> <e-post> "<eier>" [bransje] [--origin https://…]
//                                                    A new business set up automatically (src/lib/tenant/provision.ts), as at sign-up
//   npm run tenant -- provision-resume <slug>        Goes on from where the setup stopped (asks for the password again)
//   npm run tenant -- deprovision <slug>             Removes a business that signed up itself, with its Neon project
//   npm run tenant -- journal-setup <id> <e-post> "<navn>" "<tittel>" <hpr>
//                                                    The journal for a clinic in one go: its database (a Neon project in Frankfurt),
//                                                    the key, the migrations and the first fagansvarlig. Safe to run again; does not
//                                                    switch the journal on, and lists what is left for a person (docs/journal/drift.md)
//   npm run tenant -- journal-lead <id> <e-post> "<navn>" "<tittel>" <hpr>
//                                                    The first fagansvarlig in the journal, for a year (the rest are added in the admin)
//
// Values are never taken as arguments (they would end up in the shell history) or printed.

import { isLive } from "@/lib/live/rules";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { eq, sql } from "drizzle-orm";
import { tenants } from "@/db/platform-schema";
import { connect } from "@/db/connect";
import { CLOSED_COMMANDS } from "@/closed/commands";
import { signups } from "@/db/platform-schema";
import { deprovision, provisionSignup, signupBySlug } from "@/lib/tenant/provision";
import { redirectProblems, type Redirect } from "@/lib/tenant/redirects";
import { subdomainHost } from "@/lib/tenant/hosts";
import { slugProblem } from "@/lib/tenant/slug";
import { TRADES, tradeModules, tradeOf } from "@/lib/tenant/trades";
import { runWithTenant } from "@/lib/tenant/scope";
import { platformDb, updateTenantCopy } from "@/lib/tenant/registry";
import { deleteSecret, getSecret, secretKeys, setSecret } from "@/lib/tenant/secrets";
import { MODULE_LABELS, type TenantModules, type TenantSettings } from "@/lib/tenant/types";
import { migratePlugins, pluginsToMigrate } from "@/lib/tenant/migrate";
import { moduleOn } from "@/lib/tenant/modules";

try {
  process.loadEnvFile(process.env.PLATFORM_ENV_FILE || ".env.local");
} catch {}

const domainList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

/** Reads one line from the terminal without echoing it */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const output = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    output._writeToOutput = (s: string) => {
      if (s.includes(question)) output.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

/** The login tables the platform's Better Auth needs (src/db/auth-schema.ts) that the business's database lacks */
async function missingAuthTables(id: string): Promise<string[]> {
  const url = await getSecret(id, "DATABASE_URL");
  if (!url) throw new Error(`${id} har ingen database.`);
  const res = (await connect(url, {}).execute(sql`select table_name from information_schema.tables where table_schema = 'neon_auth'`)) as unknown as { rows?: { table_name: string }[] } | { table_name: string }[];
  const have = new Set((Array.isArray(res) ? res : (res.rows ?? [])).map((r) => r.table_name));
  return ["user", "session", "account", "verification"].filter((t) => !have.has(t));
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const db = platformDb();

  switch (command) {
    case "list": {
      const rows = await db.select().from(tenants).orderBy(tenants.id);
      for (const t of rows) {
        const on = Object.entries(t.modules)
          .filter(([, v]) => v)
          .map(([k]) => k);
        console.log(`${t.id}\t${t.status}\t${t.name}\t${t.domains.join(", ")}\t[${on.join(", ")}]`);
      }
      if (rows.length === 0) console.log("Ingen bedrifter i registeret.");
      return;
    }
    case "add": {
      const [id, name, domains] = args;
      if (!id || !name) throw new Error('Bruk: add <id> "<navn>" <domene,…>');
      const settings: TenantSettings = {
        siteUrl: `https://${domainList(domains)[0] ?? `${id}.localhost`}`,
        companyName: name,
        orgNumber: "",
        phone: "",
        email: "",
        address: "",
        openingHours: [],
        shipping: { freeThreshold: null, cost: 0 },
      };
      await db.insert(tenants).values({ id, name, domains: domainList(domains), settings });
      console.log(`La til ${id}.`);
      return;
    }
    case "status": {
      const [id, status] = args;
      if (!id || (status !== "active" && status !== "paused")) throw new Error("Bruk: status <id> active|paused");
      const updated = await db.update(tenants).set({ status, updatedAt: sql`now()` }).where(eq(tenants.id, id)).returning({ id: tenants.id });
      if (updated.length === 0) throw new Error(`${id} finnes ikke i registeret`);
      console.log(`${id}: ${status}`);
      return;
    }
    case "domains": {
      const [id, domains] = args;
      if (!id || !domains) throw new Error("Bruk: domains <id> <domene,…> [--force]");
      // Its own domain is going live (src/lib/live/rules.ts): a business that signed up itself pays first
      const [row] = await db.select().from(tenants).where(eq(tenants.id, id));
      if (row && !isLive(row) && !args.includes("--force")) throw new Error(`${id} er ikke live (har ikke lagt inn kort). Bruk --force for å koble domenet likevel.`);
      const updated = await db
        .update(tenants)
        .set({ domains: domainList(domains), updatedAt: sql`now()` })
        .where(eq(tenants.id, id))
        .returning({ id: tenants.id });
      console.log(updated.length ? `Domenene til ${id} er oppdatert.` : `Fant ikke ${id}.`);
      return;
    }
    case "modules": {
      const [id, changes] = args;
      if (!id) throw new Error("Bruk: modules <id> [+shop,-blog,…]");
      const [tenant] = await db.select({ modules: tenants.modules }).from(tenants).where(eq(tenants.id, id));
      if (!tenant) throw new Error(`Fant ikke ${id}.`);
      const modules: TenantModules = { ...tenant.modules };
      for (const change of (changes ?? "").split(",").map((c) => c.trim()).filter(Boolean)) {
        const key = change.slice(1) as keyof TenantModules;
        if (!(change[0] === "+" || change[0] === "-") || !(key in MODULE_LABELS)) {
          throw new Error(`Ukjent endring «${change}». Moduler: ${Object.keys(MODULE_LABELS).join(", ")}`);
        }
        modules[key] = change[0] === "+";
      }
      // The tables of plugins switched on now, before they are saved as on (docs/plugins.md, fase 5)
      const now = pluginsToMigrate(modules).filter((m) => !moduleOn(tenant.modules, m));
      if (now.length) {
        const url = await getSecret(id, "DATABASE_URL");
        if (!url) throw new Error(`${id} har ingen DATABASE_URL, så tabellene til ${now.join(", ")} kan ikke lages.`);
        for (const [plugin, count] of Object.entries(await migratePlugins(url, modules, { only: now }))) console.log(`${plugin}: ${count} migreringer`);
      }
      if (changes) await db.update(tenants).set({ modules, updatedAt: sql`now()` }).where(eq(tenants.id, id));
      for (const [key, label] of Object.entries(MODULE_LABELS)) {
        console.log(`${modules[key as keyof TenantModules] ? "på " : "av "} ${key.padEnd(14)} ${label}`);
      }
      return;
    }
    case "secrets": {
      const [id] = args;
      if (!id) throw new Error("Bruk: secrets <id>");
      const keys = await secretKeys(id);
      console.log(keys.length ? keys.join("\n") : `${id} har ingen nøkler.`);
      return;
    }
    case "set-secret": {
      const [id, key] = args;
      if (!id || !key) throw new Error("Bruk: set-secret <id> <KEY>");
      const value = await askHidden(`Verdi for ${key} (vises ikke): `);
      if (!value) throw new Error("Tom verdi, ingenting lagret.");
      await setSecret(id, key, value);
      console.log(`${key} er lagret for ${id}.`);
      return;
    }
    case "delete-secret": {
      const [id, key] = args;
      if (!id || !key) throw new Error("Bruk: delete-secret <id> <KEY>");
      await deleteSecret(id, key);
      console.log(`${key} er slettet for ${id}.`);
      return;
    }
    case "gen-secret": {
      const [id, key] = args;
      if (!id || !key) throw new Error("Bruk: gen-secret <id> <KEY>");
      // A new JOURNAL_KEY would make every journal unreadable, so an existing key is never replaced here
      if ((await secretKeys(id)).includes(key)) throw new Error(`${id} har allerede ${key}. Den byttes ikke ut herfra.`);
      await setSecret(id, key, randomBytes(32).toString("base64"));
      console.log(`${key} er laget og lagret for ${id}, uten å vises.`);
      if (key === "JOURNAL_KEY") console.log(`Ta en kopi offline: npm run tenant:prod -- print-secret ${id} JOURNAL_KEY`);
      return;
    }
    case "print-secret": {
      const [id, key] = args;
      if (!id || key !== "JOURNAL_KEY") throw new Error("Bruk: print-secret <id> JOURNAL_KEY (bare journalnøkkelen kan vises)");
      if (!process.stdout.isTTY) throw new Error("Nøkkelen vises bare i en terminal, ikke i en fil eller et annet program.");
      const answer = await askHidden(`Skriv ${id} for å vise journalnøkkelen til ${id} én gang: `);
      if (answer !== id) throw new Error("Avbrutt.");
      const value = await getSecret(id, key);
      if (!value) throw new Error(`${id} har ingen ${key}.`);
      console.log(`\n${value}\n\nLegg den i passordbehandleren som «Tuli journalnøkkel ${id}», og tøm terminalen (cmd+K).`);
      return;
    }
    case "set-theme": {
      const [id, theme] = args;
      if (!id || theme !== "standard") throw new Error("Bruk: set-theme <id> standard");
      // Only this key: the rest of the settings (Stripe Connect, SEO …) are left as they are
      const patch = { theme };
      await db
        .update(tenants)
        .set({ settings: sql`${tenants.settings} || ${JSON.stringify(patch)}::jsonb`, updatedAt: sql`now()` })
        .where(eq(tenants.id, id));
      console.log(`${id} bruker nå standardmalen.`);
      return;
    }
    case "redirects": {
      const [id, file] = args;
      if (!id) throw new Error("Bruk: redirects <id> [fil.json]");
      const [row] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, id));
      if (!row) throw new Error(`Fant ikke «${id}»`);
      const before = row.settings.redirects ?? [];
      if (!file) {
        console.log(JSON.stringify(before, null, 2));
        return;
      }
      const list: unknown = JSON.parse(readFileSync(file, "utf8"));
      const problems = redirectProblems(list);
      if (problems.length) throw new Error(`Ingenting er lagret:\n${problems.join("\n")}`);
      // Only this key, and only the two fields
      const patch = { redirects: (list as Redirect[]).map(({ from, to }) => ({ from, to })) };
      await db
        .update(tenants)
        .set({ settings: sql`${tenants.settings} || ${JSON.stringify(patch)}::jsonb`, updatedAt: sql`now()` })
        .where(eq(tenants.id, id));
      console.log(`${id}: ${patch.redirects.length} gamle adresser sendes videre (før: ${before.length}).`);
      return;
    }
    case "content": {
      // Read only, only counts: whether the site has its own treatments and articles in its database
      const [id] = args;
      if (!id) throw new Error("Bruk: content <id>");
      const { getDb, schema } = await import("@/db");
      await runWithTenant(id, async () => {
        const tdb = getDb();
        const [[categories], [treatments], [articles]] = await Promise.all([
          tdb.select({ n: sql<number>`count(*)::int` }).from(schema.treatmentCategories),
          tdb.select({ n: sql<number>`count(*)::int` }).from(schema.treatments),
          tdb.select({ n: sql<number>`count(*)::int` }).from(schema.articles),
        ]);
        console.log(`${id}: ${categories.n} kategorier og ${treatments.n} behandlinger, ${articles.n} artikler i databasen`);
      });
      return;
    }
    case "copy": {
      const [id, flag, list, yes] = args;
      if (!id || (flag && (flag !== "--fjern" || !list))) throw new Error("Bruk: copy <id> [--fjern <nøkkel,…> [--ja]]");
      const [row] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, id));
      if (!row) throw new Error(`Fant ikke «${id}»`);
      const copy: Record<string, string | undefined> = { ...row.settings.copy };
      if (!flag) {
        const keys = Object.keys(copy).sort();
        for (const key of keys) console.log(`${key}: ${copy[key]}`);
        console.log(`${id}: ${keys.length} egne tekster`);
        return;
      }
      const remove = list.split(",").map((k) => k.trim()).filter(Boolean);
      const found = remove.filter((k) => k in copy);
      for (const key of remove) console.log(key in copy ? `Fjernes: ${key}: ${copy[key]}` : `Finnes ikke: ${key}`);
      if (!found.length) return;
      if (yes !== "--ja") {
        console.log("Ingenting er endret. Kjør med --ja for å fjerne.");
        return;
      }
      // Only these keys; the business's other texts are left as they are
      await updateTenantCopy(id, {}, found);
      console.log(`${id}: ${found.length === 1 ? "1 tekst" : `${found.length} tekster`} fjernet. Det vises innen et minutt.`);
      return;
    }
    case "set-auth": {
      const [id, auth] = args;
      if (!id || (auth !== "neon" && auth !== "tuli")) throw new Error("Bruk: set-auth <id> neon|tuli");
      const [t] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, id));
      if (!t) throw new Error(`${id} finnes ikke i registeret.`);
      if (auth === "tuli") {
        // The platform's Better Auth reads the login tables in the business's own database. A business that
        // borrows another's Neon Auth has none (tulitest 2026-11-29: every login answered 500).
        const missing = await missingAuthTables(id);
        if (missing.length) throw new Error(`${id} mangler innloggingstabellene i sin egen database (neon_auth: ${missing.join(", ")}). Innloggingen er ikke byttet. Se docs/egen-innlogging.md.`);
        if (!(await secretKeys(id)).includes("NEON_AUTH_COOKIE_SECRET")) throw new Error(`${id} mangler NEON_AUTH_COOKIE_SECRET. Innloggingen er ikke byttet.`);
      }
      await db
        .update(tenants)
        .set({ settings: sql`${tenants.settings} || ${JSON.stringify({ auth })}::jsonb`, updatedAt: sql`now()` })
        .where(eq(tenants.id, id));
      console.log(`${id}: innloggingen kjøres nå av ${auth === "tuli" ? "plattformen (Better Auth, Google via Tuli-konto)" : "bedriftens Neon Auth"}. Registeret bufres ett minutt.`);
      return;
    }
    case "email-domain": {
      // Its own sender domain is verified in Tuli's Resend (on), or not (off): docs/epost.md
      const [id, state] = args;
      if (!id || (state !== "on" && state !== "off")) throw new Error("Bruk: email-domain <id> on|off");
      const [t] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, id));
      if (!t) throw new Error(`${id} finnes ikke i registeret.`);
      await db
        .update(tenants)
        .set({ settings: sql`${tenants.settings} || ${JSON.stringify({ emailFromVerified: state === "on" })}::jsonb`, updatedAt: sql`now()` })
        .where(eq(tenants.id, id));
      console.log(
        state === "on"
          ? `${id}: e-posten sendes nå fra bedriftens eget domene (EMAIL_FROM) gjennom Tulis Resend. Registeret bufres ett minutt.`
          : `${id}: e-posten sendes nå fra Tulis adresse med bedriftens navn. Registeret bufres ett minutt.`
      );
      return;
    }
    case "provision":
    case "provision-resume": {
      const origins = args.flatMap((a, i) => (a === "--origin" && args[i + 1] ? [args[i + 1]] : []));
      const rest = args.filter((a, i) => a !== "--origin" && args[i - 1] !== "--origin");
      const [slug, company, orgNumber, email, owner, industry = "annet"] = rest;
      if (!slug) throw new Error('Bruk: provision <slug> "<firma>" <orgnr> <e-post> "<eier>" [bransje]');
      let signup = await signupBySlug(slug);
      if (command === "provision") {
        if (signup) throw new Error(`${slug} er allerede registrert. Bruk provision-resume.`);
        const problem = slugProblem(slug);
        if (problem) throw new Error(problem);
        if (!company || !/^\d{9}$/.test(orgNumber ?? "") || !email || !owner) throw new Error('Bruk: provision <slug> "<firma>" <orgnr (9 siffer)> <e-post> "<eier>" [bransje]');
        const trade = tradeOf(industry);
        if (!trade) throw new Error(`Bransjen er en av: ${TRADES.map((t) => t.id).join(", ")}`);
        const now = new Date();
        [signup] = await db
          .insert(signups)
          .values({ slug, companyName: company, orgNumber, ownerEmail: email.toLowerCase(), ownerName: owner, industry: trade.id, modules: tradeModules(trade), emailVerifiedAt: now, acceptedTermsAt: now, ip: "kommandolinje" })
          .returning();
      }
      if (!signup) throw new Error(`${slug} er ikke registrert.`);
      // A Google owner has no password: the user is made at the first Google login at the business
      const password = signup.state === "ferdig" || signup.ownerAuth === "google" ? undefined : await askHidden(`Passord til eieren ${signup.ownerEmail} (vises ikke, minst 8 tegn): `);
      if (password !== undefined && password.length < 8) throw new Error("Passordet må ha minst 8 tegn.");
      const state = await provisionSignup(signup.id, { password, extraOrigins: origins, onStep: (st) => console.log(`  ${st}`) });
      console.log(`${slug}: ${state}. Admin: ${process.env.PROVISION_LOCAL === "1" ? `http://${slug}.localhost:3000` : `https://${subdomainHost(slug)}`}/admin`);
      return;
    }
    case "deprovision": {
      const [slug] = args;
      if (!slug) throw new Error("Bruk: deprovision <slug>");
      const answer = await askHidden(`Skriv ${slug} for å slette bedriften, databasen og nøklene for godt: `);
      if (answer !== slug) throw new Error("Avbrutt.");
      const r = await deprovision(slug);
      console.log(`${slug} er slettet${r.projectDeleted ? ", med databasen" : ""}.`);
      return;
    }
    default: {
      // The commands of the closed plugins (src/closed/commands.ts)
      const own = CLOSED_COMMANDS[command ?? ""];
      if (own) return own(args);
      console.log("Kommandoer: list, add, status, domains, modules, secrets, set-secret, delete-secret, gen-secret, print-secret, " + [...Object.keys(CLOSED_COMMANDS), "set-theme, redirects, copy, provision, provision-resume, deprovision"].join(", "));
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
