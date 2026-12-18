-- The login tables Neon Auth makes in each business's database (schema neon_auth), for local
-- businesses only: a local Postgres has no Neon Auth, and ./drizzle does not make them (Neon owns the
-- schema in production). Mirrors the columns, keys and indexes of a real Neon Auth database
-- (read from a Neon test project 2026-11-28, PostgreSQL 17). Safe to run again.
-- Used by src/lib/tenant/provision-local.ts; apply by hand to older local databases with
--   psql -d <db> -f scripts/sql/neon-auth-local.sql

create schema if not exists neon_auth;

create table if not exists neon_auth."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null,
  image text,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null default current_timestamp,
  role text,
  banned boolean,
  "banReason" text,
  "banExpires" timestamptz
);

create table if not exists neon_auth.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references neon_auth."user"(id) on delete cascade,
  "impersonatedBy" text,
  "activeOrganizationId" text
);
create index if not exists "session_userId_idx" on neon_auth.session ("userId");

create table if not exists neon_auth.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references neon_auth."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null
);
create index if not exists "account_userId_idx" on neon_auth.account ("userId");

create table if not exists neon_auth.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null default current_timestamp
);
create index if not exists verification_identifier_idx on neon_auth.verification (identifier);

create table if not exists neon_auth.jwks (
  id uuid primary key default gen_random_uuid(),
  "publicKey" text not null,
  "privateKey" text not null,
  "createdAt" timestamptz not null,
  "expiresAt" timestamptz,
  alg text,
  crv text
);
