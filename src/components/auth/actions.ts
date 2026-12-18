"use server";

import { cookies, headers } from "next/headers";
import { getTenant } from "@/lib/tenant/context";
import { businessOrigin } from "@/lib/auth/bedrift";
import { newState, safePath, STATE_COOKIE, STATE_PATH, STATE_SECONDS } from "@/lib/auth/assertion";
import { kontoOriginFor } from "@/lib/auth/tuli-konto-rules";

// What the browser needs to know about the business's login (src/lib/auth/bedrift.ts): who runs it,
// and where «Fortsett med Google» goes when Tuli-konto does.

export async function authKind(): Promise<"neon" | "tuli"> {
  return (await getTenant()).settings.auth === "tuli" ? "tuli" : "neon";
}

/** Tuli-konto's address for «Fortsett med Google» at this business, or null for Neon Auth */
export async function tuliGoogleUrl(callbackPath: string): Promise<string | null> {
  const tenant = await getTenant();
  if (tenant.settings.auth !== "tuli") return null;
  const host = (await headers()).get("host") ?? "";
  // The note that comes back is only accepted in this browser (src/lib/auth/bedrift.ts)
  const state = newState();
  (await cookies()).set(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: STATE_PATH, maxAge: STATE_SECONDS });
  const q = new URLSearchParams({ bedrift: tenant.id, fra: businessOrigin(host), neste: safePath(callbackPath), state });
  return `${kontoOriginFor(host)}/api/start/konto?${q.toString()}`;
}
