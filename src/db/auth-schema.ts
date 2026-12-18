import { boolean, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

// The login tables in each business's own database (schema neon_auth, made by Neon Auth). They are
// Better Auth's own tables, so the platform's Better Auth (src/lib/auth/bedrift.ts) reads and
// writes the same users, with the same ids: the customer list, the club and bonus keep working.
// Only the columns Better Auth uses; Neon's extra columns (role, banned, organisations …) are left
// alone. Not part of drizzle's migrations: Neon owns the schema.

export const neonAuth = pgSchema("neon_auth");

/** The app makes the ids: with `generateId: "uuid"` (bedrift.ts) Better Auth leaves them out, and Neon's tables are not ours to rely on for a default */
const newId = () => uuid("id").primaryKey().$defaultFn(() => crypto.randomUUID());

export const authUser = neonAuth.table("user", {
  id: newId(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: boolean("emailVerified").notNull(),
  image: text("image"),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull().defaultNow(),
});

export const authSession = neonAuth.table("session", {
  id: newId(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: uuid("userId").notNull(),
});

export const authAccount = neonAuth.table("account", {
  id: newId(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: uuid("userId").notNull(),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull(),
});

export const authVerification = neonAuth.table("verification", {
  id: newId(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull().defaultNow(),
});

export const authSchema = { user: authUser, session: authSession, account: authAccount, verification: authVerification };
