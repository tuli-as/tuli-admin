import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgSchema, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { SignupState, SiteDraft, TenantModules, TenantPlan, TenantSettings, TenantStatus } from "@/lib/tenant/types";

// The business register (PLATFORM_DATABASE_URL), separate from the businesses' own databases.
// Each business keeps its own database and its own Neon Auth; this register says which domains
// belong to which business, what it has switched on, and holds its keys (encrypted).
// Migrations: `npx drizzle-kit generate --config drizzle.platform.config.ts` and `… migrate …`.

export const tenants = pgTable("tenants", {
  /** Short id, also the folder of its public pages: src/app/sites/<id> */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Hostnames without port, lower case: "lindehud.no", "www.lindehud.no", "linde.localhost" */
  domains: text("domains").array().notNull().default([]),
  status: text("status").$type<TenantStatus>().notNull().default("active"),
  modules: jsonb("modules").$type<TenantModules>().notNull().default({}),
  settings: jsonb("settings").$type<TenantSettings>().notNull(),
  /** prøve: free trial until trial_ends_at. aktiv: paying, or set up by Tuli. pause / avsluttet: not served. */
  plan: text("plan").$type<TenantPlan>().notNull().default("aktiv"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  /** Organisasjonsnummer, one trial per business */
  orgNumber: text("org_number"),
  ownerEmail: text("owner_email"),
  /** registrering: made by the business at app.tuli.no/start. manuell: set up by Tuli. */
  createdVia: text("created_via").$type<"registrering" | "manuell">().notNull().default("manuell"),
  /** The public site is shown; until then visitors see «Kommer snart» (the admin works either way) */
  sitePublished: boolean("site_published").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("tenants_org_number_idx").on(t.orgNumber)]);

/**
 * Keys per business (DATABASE_URL, NEON_AUTH_*, STRIPE_*, VIPPS_*, PROFRAKT_* …), encrypted with
 * AES-256-GCM and PLATFORM_SECRET_KEY (src/lib/tenant/secrets.ts). Never in code, logs or chat.
 */
export const tenantSecrets = pgTable(
  "tenant_secrets",
  {
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** base64(iv | auth tag | ciphertext) */
    value: text("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.key] })]
);

/**
 * One sign-up at app.tuli.no/start, and how far the automatic setup has come
 * (src/lib/tenant/provision.ts). A step that fails is tried again from where it stopped, and a
 * Neon project left by a sign-up that never finished can be found and removed.
 */
export const signups = pgTable(
  "signups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The business id and the subdomain: <slug>.tuli.no */
    slug: text("slug").notNull(),
    /** Empty for a business that has no organisation number yet */
    orgNumber: text("org_number"),
    companyName: text("company_name").notNull(),
    address: text("address").notNull().default(""),
    industry: text("industry").notNull().default("annet"),
    modules: jsonb("modules").$type<TenantModules>().notNull().default({}),
    ownerName: text("owner_name").notNull(),
    ownerEmail: text("owner_email").notNull(),
    /** How the owner logs in: "google" (no user made in advance) or "passord" */
    ownerAuth: text("owner_auth").$type<"google" | "passord">().notNull().default("passord"),
    /** sha256 of the code sent by e-mail, and when it was confirmed */
    emailCodeHash: text("email_code_hash"),
    emailCodeSentAt: timestamp("email_code_sent_at", { withTimezone: true }),
    emailCodeAttempts: integer("email_code_attempts").notNull().default(0),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    acceptedTermsAt: timestamp("accepted_terms_at", { withTimezone: true }),
    state: text("state").$type<SignupState>().notNull().default("ny"),
    neonProjectId: text("neon_project_id"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    ip: text("ip").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("signups_slug_idx").on(t.slug)]
);

/** A business asks Tuli to switch on a module it cannot switch on itself (kasse, journal) */
export const moduleRequests = pgTable("module_requests", {
  id: serial("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  module: text("module").$type<keyof TenantModules>().notNull(),
  requestedBy: text("requested_by").notNull(),
  note: text("note").notNull().default(""),
  status: text("status").$type<"ny" | "innvilget" | "avslått">().notNull().default("ny"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  handledAt: timestamp("handled_at", { withTimezone: true }),
  handledBy: text("handled_by"),
});

/**
 * Drafts of a business's website from the website builder (Ryan 2026-11-24; src/lib/tenant/drafts.ts).
 * «utkast»: a named draft the whole team sees, changed only when someone presses «Lagre». «arbeid»: one
 * person's working copy while they edit, which their preview shows; not a draft until it is saved.
 */
export const siteDrafts = pgTable(
  "site_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"utkast" | "arbeid">().notNull(),
    name: text("name").notNull().default(""),
    /** «arbeid»: whose it is (the admin's user id) */
    ownerId: text("owner_id"),
    /** «arbeid»: the draft it was opened from (null = the published website) */
    basedOn: uuid("based_on"),
    /** «arbeid»: changed since it was opened or saved */
    changed: boolean("changed").notNull().default(false),
    data: jsonb("data").$type<SiteDraft>().notNull(),
    createdBy: text("created_by").notNull().default(""),
    updatedBy: text("updated_by").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("site_drafts_tenant_idx").on(t.tenantId, t.kind), uniqueIndex("site_drafts_arbeid_idx").on(t.tenantId, t.ownerId).where(sql`kind = 'arbeid'`)]
);

/**
 * What has happened to a business's website (Ryan 2026-11-29; src/lib/tenant/site-events.ts): published,
 * taken down, drafts saved, pages and functions switched, the business's details changed. Shown under
 * «Siste endringer» on Nettside, with who did it. Written by the admin's actions, and later by Tuli's AI
 * too (`by` says who), so the team can see what was changed and by whom.
 */
export const siteEvents = pgTable(
  "site_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** The person's name (or e-mail), or «Tuli AI» */
    by: text("by").notNull().default(""),
    /** The admin's user id, when a person did it */
    byId: text("by_id"),
    kind: text("kind").notNull(),
    /** One line, as it is shown: «Publiserte nettsiden», «Lagret utkastet «Jul»» */
    text: text("text").notNull(),
  },
  (t) => [index("site_events_tenant_idx").on(t.tenantId, t.at)]
);

// Tuli-konto (src/lib/auth/tuli-konto.ts): Tuli's own login on app.tuli.no, Better Auth run by us
// with Tuli's own Google client (docs/egen-innlogging.md). Its own schema, apart from the
// businesses: a login here is never a login at a business. Better Auth's own field names; no
// Google tokens are kept (the columns stay empty) and no IP addresses.
export const tuliKonto = pgSchema("tuli_konto");

export const kontoUser = tuliKonto.table("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const kontoSession = tuliKonto.table(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => kontoUser.id, { onDelete: "cascade" }),
  },
  (t) => [index("tuli_konto_session_user_idx").on(t.userId)]
);

export const kontoAccount = tuliKonto.table(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => kontoUser.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tuli_konto_account_user_idx").on(t.userId)]
);

export const kontoVerification = tuliKonto.table(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tuli_konto_verification_identifier_idx").on(t.identifier)]
);

/**
 * Fart og oppetid for the businesses' public sites (src/lib/drift/site-checks.ts), checked every
 * morning by /api/cron/drift and shown in the platform's own panel at app.tuli.no/drift. kind
 * "uptime": the home page's status and answer time. kind "pagespeed": Google PageSpeed for mobile or
 * desktop in data (scores only, no page content). Kept for 13 months.
 */
export const siteChecks = pgTable(
  "site_checks",
  {
    id: serial("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    kind: text("kind").$type<"uptime" | "pagespeed">().notNull(),
    ok: boolean("ok").notNull(),
    status: integer("status"),
    ms: integer("ms"),
    data: jsonb("data"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("site_checks_tenant_idx").on(t.tenantId, t.kind, t.checkedAt)]
);

/**
 * Tuli's own people logged in to the platform's panel (app.tuli.no/drift) with the Tuli app
 * (docs/mobilapp.md). The same as app_enheter in a business's database, for the push notifications
 * from drift (new conversations in the chat, sign-ups). Only for e-mails in PLATFORM_ADMIN_EMAILS.
 */
export const driftEnheter = pgTable(
  "drift_enheter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    platform: text("platform").notNull().default(""),
    pushToken: text("push_token"),
    varslerAv: text("varsler_av").array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("drift_enheter_email_idx").on(t.email)]
);

/**
 * Tuli's people in a business's admin through «Åpne admin» in the platform's panel (src/lib/auth/drift-pass.ts),
 * one row per session (security review 2026-12-16, finding 16). The session's cookie names its row, and it
 * only holds while the row is there: «Logg ut overalt» in the panel deletes the person's rows. Rows older
 * than the session (8 hours) are deleted when a new one is made.
 */
export const driftOkter = pgTable(
  "drift_okter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    bedrift: text("bedrift").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("drift_okter_email_idx").on(t.email)]
);
