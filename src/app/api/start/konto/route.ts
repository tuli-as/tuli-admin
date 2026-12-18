import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { kontoAccount } from "@/db/platform-schema";
import { tuliKontoFor } from "@/lib/auth/tuli-konto";
import { isBusinessOrigin } from "@/lib/auth/tuli-konto-rules";
import { isState, safePath, signAssertion } from "@/lib/auth/assertion";
import { isAppHost } from "@/lib/tenant/hosts";
import { getTenantById, normalizeHost, platformDb } from "@/lib/tenant/registry";

// «Fortsett med Google» at a business whose login the platform runs (settings.auth = "tuli",
// src/lib/auth/bedrift.ts) comes here, on app.tuli.no:
//   1. Tuli-konto logs the person in with Google (src/lib/auth/tuli-konto.ts), back to this address
//   2. a signed note (src/lib/auth/assertion.ts) says who it is, for this business and address only
//   3. the login on app.tuli.no is ended, and the browser goes back to the business's
//      /api/auth/tuli-konto/callback, which logs the person in there
// Google only ever sees app.tuli.no, so no business needs its own Google keys or redirect address.
//   ?bedrift=<id>&fra=<the business's address>&neste=<path there>&state=<the value in a cookie at the business>

export const dynamic = "force-dynamic";

/** Copies the cookies Better Auth set or cleared onto our own redirect */
function withCookies(to: string, from: Response | null): NextResponse {
  const res = NextResponse.redirect(to);
  for (const c of from?.headers.getSetCookie() ?? []) res.headers.append("set-cookie", c);
  return res;
}

export async function GET(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (!isAppHost(normalizeHost(host))) return NextResponse.json({ error: "Ikke her" }, { status: 404 });
  const konto = tuliKontoFor(host);
  const key = process.env.PLATFORM_AUTH_SECRET?.trim();
  if (!konto || !key) return NextResponse.json({ error: "Innlogging er ikke satt opp" }, { status: 503 });

  const q = request.nextUrl.searchParams;
  const bedrift = q.get("bedrift") ?? "";
  const fra = q.get("fra") ?? "";
  const neste = safePath(q.get("neste"));
  const state = q.get("state") ?? "";
  const tenant = bedrift ? await getTenantById(bedrift) : null;
  if (!tenant || tenant.settings.auth !== "tuli" || !isBusinessOrigin(fra, tenant.id, tenant.domains, process.env.NODE_ENV === "development")) {
    console.warn("[tuli-konto] broker refused", { bedrift, fra });
    return NextResponse.json({ error: "Ukjent bedrift eller adresse" }, { status: 400 });
  }
  const loginPage = `${fra}${neste.startsWith("/konto") ? "/konto/logg-inn" : "/admin/logg-inn"}`;
  // Started from an older page, or a link someone made: back to the login, to start again
  if (!isState(state)) return NextResponse.redirect(`${loginPage}?feil=google&error=tuli_konto_state`);
  if (q.get("google") === "feil") return NextResponse.redirect(`${loginPage}?feil=google&error=${encodeURIComponent(q.get("error") ?? "")}`);

  const session = await konto.api.getSession({ headers: request.headers }).catch(() => null);
  if (!session?.user.emailVerified) {
    // Back here after Google, with the same question
    const self = `/api/start/konto?${new URLSearchParams({ bedrift, fra, neste, state }).toString()}`;
    const res = await konto.api.signInSocial({ body: { provider: "google", callbackURL: self, errorCallbackURL: `${self}&google=feil` }, headers: request.headers, asResponse: true });
    const body = res.ok ? ((await res.clone().json()) as { url?: string }) : null;
    if (!body?.url) return NextResponse.redirect(`${loginPage}?feil=google`);
    return withCookies(body.url, res);
  }

  const [account] = await platformDb()
    .select({ accountId: kontoAccount.accountId })
    .from(kontoAccount)
    .where(and(eq(kontoAccount.userId, session.user.id), eq(kontoAccount.providerId, "google")));
  if (!account) return NextResponse.redirect(`${loginPage}?feil=google`);
  const token = signAssertion({ bedrift: tenant.id, origin: fra, neste, state, sub: account.accountId, email: session.user.email, name: session.user.name ?? "", image: session.user.image ?? null }, key);
  // The login on app.tuli.no has done its job
  const out = await konto.api.signOut({ headers: request.headers, asResponse: true }).catch(() => null);
  return withCookies(`${fra}/api/auth/tuli-konto/callback?token=${encodeURIComponent(token)}`, out);
}
