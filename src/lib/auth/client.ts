"use client";

import { createAuthClient } from "@neondatabase/auth/next";
import { createAuthClient as createBetterAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { authKind } from "@/components/auth/actions";

// Browser side of the business's login (talks to /api/auth): Neon Auth's client, or the plain
// Better Auth client when the platform runs the login (src/lib/auth/bedrift.ts). Used for the
// e-mail codes and Neon's «Fortsett med Google»; e-mail and password go through server actions.
type Client = ReturnType<typeof createAuthClient>;
let neon: Client | null = null;
let tuli: Client | null = null;
let kind: Promise<"neon" | "tuli"> | null = null;

/** Neon Auth's client: «Fortsett med Google» at a business on Neon Auth */
export function getAuthClient(): Client {
  if (!neon) neon = createAuthClient();
  return neon;
}

/** The client for this business's login, whichever runs it (same methods for the e-mail codes) */
export async function authClient(): Promise<Client> {
  kind ??= authKind().catch(() => "neon" as const);
  if ((await kind) === "neon") return getAuthClient();
  if (!tuli) tuli = createBetterAuthClient({ plugins: [emailOTPClient()] }) as unknown as Client;
  return tuli;
}
