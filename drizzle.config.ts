import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env files itself
try {
  process.loadEnvFile(".env.local");
} catch {}

// npx drizzle-kit generate   → SQL migrations in ./drizzle from src/db/schema.ts
// npx drizzle-kit migrate    → apply them to DATABASE_URL (pull it with `vercel env pull .env.local`)
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
