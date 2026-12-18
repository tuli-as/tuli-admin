import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import pg from "pg";
import { isLocalDatabase } from "./connect";
import * as schema from "./schema";
import { scopedTenantId } from "@/lib/tenant/scope";

// The current business's own database. getDb() is synchronous and used everywhere, so it returns
// one Drizzle instance whose connection is chosen when a query runs (queries are async anyway):
// the business from src/lib/tenant/context.ts → its DATABASE_URL in the register. One client per
// database is kept for the life of the server instance.
//
// - In Next with the register (PLATFORM_DATABASE_URL): always the business's DATABASE_URL from
//   the register. No fallback to process.env: a business without a database gets an error, never
//   another business's data.
// - In Next without the register: process.env.DATABASE_URL.
// - Scripts (outside Next): runWithTenant(id, …) → the register, else process.env.DATABASE_URL.
//
// Neon over HTTP in production; when the databases are local (development), node-postgres.
// Transactions are not supported (neither by neon-http nor by this lazy connection).

const inNext = () => Boolean(process.env.NEXT_RUNTIME || process.env.NEXT_PHASE);
const hasRegistry = () => Boolean(process.env.PLATFORM_DATABASE_URL);

async function businessDatabaseUrl(tenantId: string): Promise<string> {
  const { getSecret } = await import("@/lib/tenant/secrets");
  const url = await getSecret(tenantId, "DATABASE_URL");
  if (!url) throw new Error(`${tenantId} has no DATABASE_URL in the register`);
  return url;
}

async function currentDatabaseUrl(): Promise<string> {
  const scoped = scopedTenantId();
  if (scoped && hasRegistry()) return businessDatabaseUrl(scoped);
  if (inNext() && hasRegistry()) {
    const { getTenantId } = await import("@/lib/tenant/context");
    return businessDatabaseUrl(await getTenantId());
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

/** Local databases in development: decided by the register's (or DATABASE_URL's) address */
function localDriver(): boolean {
  const url = process.env.PLATFORM_DATABASE_URL || process.env.DATABASE_URL || "";
  return isLocalDatabase(url);
}

const neonClients = new Map<string, NeonQueryFunction<false, false>>();
const pgPools = new Map<string, pg.Pool>();

const lazyNeon = {
  query: async (text: string, params: unknown[], options: object) => {
    const url = await currentDatabaseUrl();
    let client = neonClients.get(url);
    if (!client) neonClients.set(url, (client = neon(url)));
    return client.query(text, params, options);
  },
  transaction: () => {
    throw new Error("Transactions are not supported by getDb()");
  },
};

const lazyPg = {
  query: async (...args: Parameters<pg.Pool["query"]>) => {
    const url = await currentDatabaseUrl();
    let pool = pgPools.get(url);
    if (!pool) pgPools.set(url, (pool = new pg.Pool({ connectionString: url, max: 3 })));
    return pool.query(...args);
  },
};

type Db = ReturnType<typeof drizzleNeon<typeof schema>>;
let _db: Db | null = null;

/** True when the app has a database for the business (with the register: always) */
export function hasDatabase(): boolean {
  return hasRegistry() || Boolean(process.env.DATABASE_URL);
}

export function getDb(): Db {
  if (!_db) {
    _db = localDriver()
      ? (drizzlePg({ client: lazyPg as unknown as pg.Pool, schema }) as unknown as Db)
      : drizzleNeon({ client: lazyNeon as unknown as NeonQueryFunction<false, false>, schema });
  }
  return _db;
}

export { schema };
