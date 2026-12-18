import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { isLocalDatabase } from "@/db/connect";

// Sign-ups on this machine without Neon (PROVISION_LOCAL=1, docs/simulering/README.md): the business
// gets a database in the local Postgres instead of a Neon project, with the login tables Neon Auth
// would have made (scripts/sql/neon-auth-local.sql). Its login is the platform's Better Auth («tuli»),
// which needs only the database and a cookie secret. Many businesses can be made and removed for free.
// Never in production: refused on Vercel, in a production build, and with a register that is not local.

/** Local sign-ups are switched on, and allowed here */
export function provisionLocally(): boolean {
  if (process.env.PROVISION_LOCAL !== "1") return false;
  assertLocal();
  return true;
}

export function assertLocal(): void {
  const registry = process.env.PLATFORM_DATABASE_URL ?? "";
  if (process.env.VERCEL || process.env.NODE_ENV === "production" || !isLocalDatabase(registry)) {
    throw new Error("Lokal oppsett (PROVISION_LOCAL) kjører bare på en maskin med lokalt register");
  }
}

/** «tuli_<slug>_dev», or «tuli_<slug>_journal_dev» for its journal; the slug is already checked (lower case letters, digits and -) */
export function localDatabaseName(slug: string, kind?: "journal"): string {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Ugyldig adresse");
  return `tuli_${slug.replace(/-/g, "_")}${kind ? `_${kind}` : ""}_dev`;
}

/** The address of another database on the same local server as the register */
function sameServer(database: string): string {
  const url = new URL(process.env.PLATFORM_DATABASE_URL!);
  url.pathname = `/${database}`;
  return url.toString();
}

/**
 * Makes the business's database (if it is not there) with the login tables. Returns its address.
 * «journal»: the database for its journal instead (src/lib/journal/setup.ts), empty, without login tables.
 */
export async function createLocalDatabase(slug: string, kind?: "journal"): Promise<string> {
  assertLocal();
  const name = localDatabaseName(slug, kind);
  const admin = new Pool({ connectionString: sameServer("postgres"), max: 1 });
  try {
    const { rowCount } = await admin.query("select 1 from pg_database where datname = $1", [name]);
    if (!rowCount) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end().catch(() => {});
  }
  const url = sameServer(name);
  if (kind === "journal") return url;
  const db = new Pool({ connectionString: url, max: 1 });
  try {
    await db.query(await readFile(path.join(process.cwd(), "scripts/sql/neon-auth-local.sql"), "utf8"));
  } finally {
    await db.end().catch(() => {});
  }
  return url;
}

/** Removes the business's local database, and its local journal database, if they are there */
export async function dropLocalDatabase(slug: string): Promise<void> {
  assertLocal();
  const admin = new Pool({ connectionString: sameServer("postgres"), max: 1 });
  try {
    await admin.query(`drop database if exists "${localDatabaseName(slug)}" with (force)`);
    await admin.query(`drop database if exists "${localDatabaseName(slug, "journal")}" with (force)`);
  } finally {
    await admin.end().catch(() => {});
  }
}

/** The marker stored as the sign-up's Neon project when the database is local */
export const LOCAL_PROJECT_PREFIX = "local:";
