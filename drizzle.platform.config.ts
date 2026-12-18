import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env files itself. PLATFORM_ENV_FILE=.env.platform.local points it at
// the register in production (Neon project "plattform"); otherwise the local one in .env.local.
try {
  process.loadEnvFile(process.env.PLATFORM_ENV_FILE || ".env.local");
} catch {}

// The business register, separate from the businesses' own databases (drizzle.config.ts):
// npx drizzle-kit generate --config drizzle.platform.config.ts --name <navn>
// npx drizzle-kit migrate  --config drizzle.platform.config.ts   → PLATFORM_DATABASE_URL
// PLATFORM_ENV_FILE=.env.platform.local npx drizzle-kit migrate --config drizzle.platform.config.ts → production
export default defineConfig({
  schema: "./src/db/platform-schema.ts",
  out: "./drizzle-platform",
  dialect: "postgresql",
  dbCredentials: { url: process.env.PLATFORM_DATABASE_URL ?? "" },
});
