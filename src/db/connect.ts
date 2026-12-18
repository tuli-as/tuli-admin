import "server-only";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";

// Neon over HTTP in production: no connection pool to manage, works in serverless functions.
// A local Postgres (postgres://…@localhost) goes through node-postgres, for development only.
// Both are typed as the Neon client, which is what the queries are written against.

export function isLocalDatabase(url: string): boolean {
  return /@(localhost|127\.0\.0\.1)[:/]/.test(url);
}

export function connect<S extends Record<string, unknown>>(url: string, schema: S) {
  return (isLocalDatabase(url) ? drizzlePg(url, { schema }) : drizzleNeon(url, { schema })) as ReturnType<
    typeof drizzleNeon<S>
  >;
}
