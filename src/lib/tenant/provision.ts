import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { connect } from "@/db/connect";
import { authSchema, authUser } from "@/db/auth-schema";
import { moduleRequests, signups, tenants } from "@/db/platform-schema";
import { platformDb } from "./registry";
import { getSecret, setSecret } from "./secrets";
import { subdomainHost } from "./hosts";
import { startSettings } from "./trades";
import { migrateDatabase, migratePlugins } from "./migrate";
import { addAuthDomain, createProject, deleteProject, enableAuth, mainBranch } from "./neon-api";
import type { SignupState } from "./types";
import { createLocalDatabase, dropLocalDatabase, LOCAL_PROJECT_PREFIX, provisionLocally } from "./provision-local";
import { runWithTenant } from "./scope";
import { addAdmin } from "@/lib/admin/access";
import { sendInvite } from "@/lib/email/invite";

// Sets up a new business automatically from a sign-up (docs/programvare.md). Each step is stored
// in signups.state when it is done, so a step that fails is tried again from where it stopped:
//
//   ny → bedrift     the business in the register, paused, free until it goes live
//      → database    its own Neon project in Frankfurt, DATABASE_URL
//      → innlogging  Neon Auth on the main branch, <slug>.tuli.no as trusted domain, the keys
//      → migrert     the schema (./drizzle)
//      → eier        ADMIN_EMAILS, and the owner in the business's Neon Auth with a password. A
//                    Google owner gets no user in advance: Neon Auth makes it at the first «Fortsett
//                    med Google» at the business, and a user made here with a password would block
//                    that (account_not_linked).
//      → ferdig      the business is active, and the owner can log in at <slug>.tuli.no/admin
//
// The owner's password is only in memory for the «eier» step, never stored.
//
// PROVISION_LOCAL=1 (development only, provision-local.ts): a database in the local Postgres instead
// of Neon, no Neon Auth (the platform's Better Auth needs only the cookie secret), and the business
// on <slug>.localhost. For simulating sign-ups (docs/simulering/README.md).

export type Signup = typeof signups.$inferSelect;

export interface ProvisionOptions {
  /** The owner's password, for the «eier» step */
  password?: string;
  /** Extra addresses allowed to use the login, e.g. a test address on vercel.app */
  extraOrigins?: string[];
  /** Called after each step, for progress */
  onStep?: (state: SignupState) => void;
  /** The team the owner invited (src/lib/signup/invites.ts): added to admin_users, and e-mailed when done */
  invites?: string[];
  /** The business's admin login, for the invite e-mails (businessLinks in src/lib/signup/rules.ts) */
  loginUrl?: string;
}

async function setState(id: string, state: SignupState, extra: Partial<Signup> = {}) {
  await platformDb()
    .update(signups)
    .set({ state, error: null, updatedAt: new Date(), ...extra })
    .where(eq(signups.id, id));
}

export async function signupBySlug(slug: string): Promise<Signup | null> {
  const [row] = await platformDb().select().from(signups).where(eq(signups.slug, slug));
  return row ?? null;
}

/** Creates the owner in the business's Neon Auth (Better Auth's email sign-up) */
async function createOwner(baseUrl: string, origin: string, s: Signup, password: string) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email: s.ownerEmail, password, name: s.ownerName }),
  });
  if (res.ok) return;
  const text = await res.text();
  // A second attempt after the user was made: fine
  if (/already exists|USER_ALREADY_EXISTS/i.test(text)) return;
  throw new Error(`Kunne ikke opprette eieren: ${res.status} ${text.slice(0, 200)}`);
}

/** The owner in a local business: the platform's Better Auth on the business's own database */
async function createOwnerLocal(slug: string, origin: string, s: Signup, password: string) {
  const { betterAuthFor } = await import("@/lib/auth/bedrift");
  const auth = await betterAuthFor(slug, new URL(origin).host, null);
  if (!auth) throw new Error("Innloggingen mangler");
  try {
    await auth.api.signUpEmail({ body: { email: s.ownerEmail, password, name: s.ownerName } });
  } catch (error) {
    if (!/already exists|USER_ALREADY_EXISTS/i.test(String((error as { body?: { code?: string } }).body?.code ?? error))) throw error;
  }
}

/**
 * The owner's e-mail is confirmed: the sign-up's code proved it (signups.emailVerifiedAt), but the e-mail
 * sign-up stores emailVerified false, so Min konto asked an owner who had just typed the code to confirm the
 * e-mail (simulering 2026-11-29, F13). Only the owner's own row, and only from false to true.
 */
async function markOwnerVerified(slug: string, email: string) {
  const url = await getSecret(slug, "DATABASE_URL");
  if (!url) return;
  const db = connect(url, authSchema);
  await db
    .update(authUser)
    .set({ emailVerified: true, updatedAt: new Date() })
    .where(and(sql`lower(${authUser.email}) = ${email.trim().toLowerCase()}`, eq(authUser.emailVerified, false)));
}

/** Runs the remaining steps of a sign-up. Returns the final state, or throws with the error stored. */
export async function provisionSignup(signupId: string, opts: ProvisionOptions = {}): Promise<SignupState> {
  const db = platformDb();
  let [s] = await db.select().from(signups).where(eq(signups.id, signupId));
  if (!s) throw new Error("Fant ikke registreringen");
  if (s.state === "ferdig") return s.state;
  if (!s.emailVerifiedAt || !s.acceptedTermsAt) throw new Error("E-posten er ikke bekreftet, eller vilkårene er ikke godtatt");

  const slug = s.slug;
  const local = provisionLocally();
  const origin = local ? `http://${slug}.localhost:3000` : `https://${subdomainHost(slug)}`;
  await db.update(signups).set({ attempts: sql`${signups.attempts} + 1`, updatedAt: new Date() }).where(eq(signups.id, s.id));

  try {
    if (s.state === "ny" || s.state === "feilet") {
      const existing = await db.select({ id: tenants.id, ownerEmail: tenants.ownerEmail }).from(tenants).where(eq(tenants.id, slug));
      if (existing.length && existing[0].ownerEmail !== s.ownerEmail) throw new Error("Adressen er allerede i bruk");
      if (!existing.length) {
        await db.insert(tenants).values({
          id: slug,
          name: s.companyName,
          domains: [local ? `${slug}.localhost` : subdomainHost(slug)],
          status: "paused",
          modules: s.modules,
          // Google through Tuli-konto from the start, so Google names Tuli and not Neon (Ryan 2026-11-22;
          // docs/egen-innlogging.md). The Neon Auth below is still set up: the users live in its tables.
          settings: {
            ...startSettings({ siteUrl: origin, companyName: s.companyName, orgNumber: s.orgNumber ?? "", address: s.address, email: s.ownerEmail, chosen: s.industry }),
            auth: "tuli",
          },
          // Free with no time limit until it goes live (src/lib/billing/rules.ts, Ryan 2026-11-28)
          plan: "gratis",
          trialEndsAt: null,
          orgNumber: s.orgNumber,
          ownerEmail: s.ownerEmail,
          createdVia: "registrering",
          sitePublished: false,
        });
      }
      await setState(s.id, "bedrift");
      opts.onStep?.("bedrift");
      s = { ...s, state: "bedrift" };
    }

    if (s.state === "bedrift") {
      let projectId = s.neonProjectId;
      if (!projectId && local) {
        const url = await createLocalDatabase(slug);
        projectId = `${LOCAL_PROJECT_PREFIX}${slug}`;
        await db.update(signups).set({ neonProjectId: projectId }).where(eq(signups.id, s.id));
        await setSecret(slug, "DATABASE_URL", url);
      } else if (!projectId) {
        const project = await createProject(`tuli-${slug}`);
        projectId = project.projectId;
        // The project id first, so a project is never lost if the next line fails
        await db.update(signups).set({ neonProjectId: projectId }).where(eq(signups.id, s.id));
        await setSecret(slug, "DATABASE_URL", project.databaseUrl);
      } else if (!(await getSecret(slug, "DATABASE_URL"))) {
        throw new Error("Prosjektet finnes, men adressen til databasen mangler. Slett registreringen og start på nytt.");
      }
      await setState(s.id, "database", { neonProjectId: projectId });
      opts.onStep?.("database");
      s = { ...s, state: "database", neonProjectId: projectId };
    }

    if (s.state === "database") {
      const projectId = s.neonProjectId!;
      if (!projectId.startsWith(LOCAL_PROJECT_PREFIX)) {
        const branchId = await mainBranch(projectId);
        const auth = await enableAuth(projectId, branchId);
        for (const o of [origin, ...(opts.extraOrigins ?? [])]) await addAuthDomain(projectId, branchId, o);
        await setSecret(slug, "NEON_AUTH_BASE_URL", auth.baseUrl);
      }
      if (!(await getSecret(slug, "NEON_AUTH_COOKIE_SECRET"))) await setSecret(slug, "NEON_AUTH_COOKIE_SECRET", randomBytes(32).toString("base64url"));
      await setState(s.id, "innlogging");
      opts.onStep?.("innlogging");
      s = { ...s, state: "innlogging" };
    }

    if (s.state === "innlogging") {
      const url = await getSecret(slug, "DATABASE_URL");
      if (!url) throw new Error("Adressen til databasen mangler");
      await migrateDatabase(url, "./drizzle", { waitMs: 90_000 });
      // The plugins it starts with that have their own tables (docs/plugins.md, fase 5)
      await migratePlugins(url, s.modules);
      await setState(s.id, "migrert");
      opts.onStep?.("migrert");
      s = { ...s, state: "migrert" };
    }

    if (s.state === "migrert") {
      if (s.ownerAuth !== "google") {
        if (!opts.password) throw new Error("Passordet til eieren trengs for å fullføre");
        if (s.neonProjectId?.startsWith(LOCAL_PROJECT_PREFIX)) await createOwnerLocal(slug, origin, s, opts.password);
        else {
          const baseUrl = await getSecret(slug, "NEON_AUTH_BASE_URL");
          if (!baseUrl) throw new Error("Innloggingen mangler");
          await createOwner(baseUrl, origin, s, opts.password);
        }
        await markOwnerVerified(slug, s.ownerEmail);
      }
      await setSecret(slug, "ADMIN_EMAILS", s.ownerEmail.toLowerCase());
      await setState(s.id, "eier");
      opts.onStep?.("eier");
      s = { ...s, state: "eier" };
    }

    const invites = opts.invites ?? [];
    if (s.state === "eier") {
      // The team gets access before the business opens (addAdmin is safe to run again)
      if (invites.length) await runWithTenant(slug, async () => {
        for (const email of invites) await addAdmin(email, s.ownerEmail);
      });
      await db.update(tenants).set({ status: "active", updatedAt: new Date() }).where(eq(tenants.id, slug));
      await setState(s.id, "ferdig", { completedAt: new Date() });
      opts.onStep?.("ferdig");
      // Best effort: the business is ready whether or not an e-mail goes out
      const loginUrl = opts.loginUrl ?? `${origin}/admin/logg-inn`;
      for (const to of invites) await sendInvite({ to, company: s.companyName, inviter: s.ownerName, loginUrl }).catch(() => false);
    }
    return "ferdig";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Never a connection string or a key in the stored error
    await db.update(signups).set({ error: message.replace(/postgres(ql)?:\/\/\S+/g, "postgres://…").slice(0, 500), updatedAt: new Date() }).where(eq(signups.id, s.id));
    throw error;
  }
}

/**
 * Removes a business that signed up itself, with its Neon project, keys and sign-up. For a test,
 * or a sign-up that never finished. Businesses set up by Tuli are refused.
 */
export async function deprovision(slug: string): Promise<{ projectDeleted: boolean }> {
  const db = platformDb();
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, slug));
  if (tenant && tenant.createdVia !== "registrering") throw new Error(`${slug} er satt opp av Tuli og slettes ikke herfra`);
  const s = await signupBySlug(slug);
  let projectDeleted = false;
  if (s?.neonProjectId?.startsWith(LOCAL_PROJECT_PREFIX)) {
    await dropLocalDatabase(slug);
    projectDeleted = true;
  } else if (s?.neonProjectId) {
    await deleteProject(s.neonProjectId);
    projectDeleted = true;
  }
  if (tenant) {
    await db.delete(moduleRequests).where(eq(moduleRequests.tenantId, slug));
    await db.delete(tenants).where(eq(tenants.id, slug));
  }
  if (s) await db.delete(signups).where(eq(signups.id, s.id));
  return { projectDeleted };
}
