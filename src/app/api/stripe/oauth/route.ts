import { NextResponse, type NextRequest } from "next/server";
import { getPlatformStripe } from "@/lib/stripe/config";
import { authorizeUrl, OAUTH_COOKIE, OAUTH_COOKIE_SECONDS, readState, stateHash } from "@/lib/stripe/oauth";
import { findTenantByStripeAccount, loadTenantById, updateTenantSettings } from "@/lib/tenant/registry";

// Back from Stripe's OAuth (src/lib/stripe/oauth.ts) on app.tuli.no: the code is exchanged for the
// business's Stripe account, which is saved as its connected account, and the owner is sent back to
// Admin → Betaling on the business's own address. Only with a state we signed, less than 30 minutes old, in the
// browser that started it (?start=, which leaves a cookie here first), and only for an account no other business has.

export const dynamic = "force-dynamic";

const back = (siteUrl: string, result: string) =>
  new Response(null, { status: 307, headers: { Location: `${siteUrl.replace(/\/$/, "")}/admin/betaling?stripe=${result}`, "Cache-Control": "no-store" } });

const invalid = () => new Response("Lenken er ugyldig eller for gammel. Start på nytt fra Admin → Betaling.", { status: 400 });

export async function GET(request: NextRequest) {
  const url = request.nextUrl;

  // From Admin → Betaling: leave the cookie, and on to Stripe
  const start = url.searchParams.get("start");
  if (start) {
    if (!readState(start)) return invalid();
    const res = NextResponse.redirect(authorizeUrl(start, url.searchParams.get("epost") ?? undefined));
    res.cookies.set(OAUTH_COOKIE, stateHash(start), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: url.pathname, maxAge: OAUTH_COOKIE_SECONDS });
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const raw = url.searchParams.get("state");
  const state = readState(raw);
  const tenant = state ? await loadTenantById(state.tenant) : null;
  if (!state || !tenant || !raw) return invalid();
  // Only in the browser that started: a link from someone else connects nothing
  if (request.cookies.get(OAUTH_COOKIE)?.value !== stateHash(raw)) return invalid();
  const siteUrl = tenant.settings.siteUrl;

  // The owner said no, or something went wrong at Stripe
  if (url.searchParams.get("error")) return back(siteUrl, "avbrutt");
  const code = url.searchParams.get("code");
  const stripe = getPlatformStripe();
  if (!code || !stripe) return back(siteUrl, "feil");

  try {
    const token = await stripe.oauth.token({ grant_type: "authorization_code", code });
    const accountId = token.stripe_user_id;
    if (!accountId) return back(siteUrl, "feil");
    // One Stripe account belongs to one business here: the webhook finds the business from the account
    const other = await findTenantByStripeAccount(accountId);
    if (other && other.id !== tenant.id) {
      console.warn("[stripe-oauth] account already used by another business", { tenant: tenant.id, other: other.id });
      // Never deauthorize here: that would also cut the other business off from its own account
      return back(siteUrl, "i-bruk");
    }
    const account = await stripe.accounts.retrieve(accountId);
    await updateTenantSettings(tenant.id, { stripeConnect: { accountId, active: Boolean(account.charges_enabled), via: "oauth" } });
    console.info("[stripe-oauth] connected", { tenant: tenant.id, account: accountId, by: state.by, charges: account.charges_enabled });
    return back(siteUrl, account.charges_enabled ? "koblet" : "ikke-klar");
  } catch (error) {
    console.error("[stripe-oauth] could not connect", { tenant: tenant.id, error: String(error) });
    return back(siteUrl, "feil");
  }
}
