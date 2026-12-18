import "server-only";
import { headers } from "next/headers";
import { getTenantId } from "@/lib/tenant/context";
import { authForTenant } from "./neon";
import { sendOtpEmail } from "./otp-email";

// The login for the current business (src/lib/auth/neon.ts): Neon Auth, or Better Auth run by the
// platform. The session cookies belong to the business's domain, so a login on one business is
// never valid on another.

async function current() {
  const h = await headers();
  return authForTenant(await getTenantId(), { host: h.get("host") ?? "", readHeaders: async () => h, sendOtp: sendOtpEmail });
}

export async function isAuthConfigured(): Promise<boolean> {
  return (await current()) !== null;
}

export async function getAuth() {
  const auth = await current();
  if (!auth) throw new Error("Innlogging er ikke satt opp for denne bedriften (NEON_AUTH_BASE_URL / NEON_AUTH_COOKIE_SECRET)");
  return auth;
}
