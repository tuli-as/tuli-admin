import { headers } from "next/headers";
import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { tuliKontoFor } from "@/lib/auth/tuli-konto";
import { isAppHost } from "@/lib/tenant/hosts";
import { normalizeHost } from "@/lib/tenant/registry";

// Auth requests from the browser: on app.tuli.no Tuli-konto answers itself (Better Auth run by us,
// src/lib/auth/tuli-konto.ts, «Fortsett med Google» in the sign-up); on a business's address they
// go on to the business's own Neon Auth.
type Context = { params: Promise<{ path: string[] }> };

function notConfigured() {
  return Response.json({ error: "Innlogging er ikke satt opp" }, { status: 503 });
}

async function handle(method: "GET" | "POST", request: Request, context: Context) {
  const host = (await headers()).get("host") ?? "";
  if (isAppHost(normalizeHost(host))) {
    const konto = tuliKontoFor(host);
    return konto ? konto.handler(request) : notConfigured();
  }
  if (!(await isAuthConfigured())) return notConfigured();
  return (await getAuth()).handler()[method](request, context);
}

export const GET = (request: Request, context: Context) => handle("GET", request, context);
export const POST = (request: Request, context: Context) => handle("POST", request, context);
