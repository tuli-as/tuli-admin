import { NextRequest, NextResponse } from "next/server";
import { authForTenant } from "@/lib/auth/neon";
import { findTenantByHost, normalizeHost, recheckTenant } from "@/lib/tenant/registry";
import { isAppHost } from "@/lib/tenant/hosts";
import { localCallbackTarget } from "@/lib/auth/tuli-konto-rules";
import { HIDDEN_HEADER, PATH_HEADER, TENANT_HEADER } from "@/lib/tenant/constants";
import { redirectFor } from "@/lib/tenant/redirects";
import { isPathEnabled, modulesForPath } from "@/lib/tenant/modules";
import { DRIFT_COOKIE, verifyDriftSession } from "@/lib/auth/drift-pass";
import { APP_COOKIE, APP_START_COOKIE, verifyAppSession } from "@/lib/app/pass";
import { PREVIEW_COOKIE, verifyPreview } from "@/lib/tenant/preview-pass";

// Runs on every request:
// 1. Finds the business from the hostname (the register, src/lib/tenant/registry.ts) and puts its
//    id in TENANT_HEADER, overwriting any value the browser sent. Unknown host → 404.
// 2. Keeps the session cookie fresh and sends visitors without a session to the right login
//    page: /admin → admin login, /konto → customer login. Whether a user is an *admin* is checked
//    on the server (src/lib/auth/admin.ts) in every admin page and action.
// 3. Serves the public pages from the business's own folder: /produkter on lindehud.no is
//    src/app/sites/linde/(shop)/produkter. /admin and /api are shared and not rewritten.
// 4. app.tuli.no is the platform's own address, not a business: only the sign-up (/start and
//    /api/start, src/app/start) is served there, with no business in the request.
// 5. Closes what the business has not switched on (src/lib/tenant/modules.ts): admin pages go
//    back to the overview, API routes and public pages answer 404. Server actions post to the
//    page they are on, so this covers the actions of those pages too.

const notFound = () =>
  new NextResponse("Fant ikke nettstedet.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });

/** An address with a file name («/img/x.webp», «/llms.txt»): never a page of a business */
const isFilePath = (pathname: string) => pathname.includes(".") && !under(pathname, "/admin") && !under(pathname, "/api") && pathname !== "/robots.txt" && pathname !== "/sitemap.xml";

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/**
 * Server-Timing shows how long the register lookup took (tenant;dur=…), so a slow first request
 * can be told apart from a slow page in the browser's network tab or with curl -I.
 */
/**
 * The host the browser asked for. In development, Next renders a server action's redirect by fetching
 * the page from http://localhost:3000 with the browser's host in x-forwarded-host; without this a
 * business on <slug>.localhost would get DEV_TENANT's page after «Publiser» or a login. Only for
 * *.localhost in development: in production the host header is the only one trusted.
 */
function requestHost(request: NextRequest): string {
  const host = request.headers.get("host") ?? "";
  if (process.env.NODE_ENV !== "development") return host;
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0].trim() ?? "";
  return /^[a-z0-9-]+\.localhost(:\d+)?$/i.test(forwarded) ? forwarded : host;
}

export default async function proxy(request: NextRequest) {
  const timing = { tenantMs: 0 };
  const response = await route(request, timing);
  response.headers.set("server-timing", `tenant;dur=${Math.round(timing.tenantMs)}`);
  return response;
}

async function route(request: NextRequest, timing: { tenantMs: number }): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // The folders behind the rewrite are not addresses of their own
  if (under(pathname, "/sites")) return notFound();

  // Files: only to send the ones a business had on its old site, or in the code before its own store, on to where
  // they are now (settings.redirects). Everything else goes on to the file itself, whatever the host
  if (isFilePath(pathname)) {
    const headers = new Headers(request.headers);
    headers.delete(TENANT_HEADER);
    const host = normalizeHost(requestHost(request));
    const redirects = isAppHost(host) ? undefined : (await findTenantByHost(host).catch(() => null))?.settings.redirects;
    const moved = redirectFor(pathname, redirects, request.nextUrl.search);
    return moved ? NextResponse.redirect(new URL(moved, request.url), 308) : NextResponse.next({ request: { headers } });
  }

  // Cron jobs run for the whole platform (vercel.json) and go through the businesses themselves
  // (src/lib/tenant/jobs.ts); they check CRON_SECRET. Never with a business from the browser.
  // The same for the platform API (/api/platform), which checks PLATFORM_API_TOKEN, and the Stripe
  // Connect webhook, where the event's account decides the business.
  // The platform's own API for Tuli's admin (src/lib/platform-api.ts) checks its own token
  if (under(pathname, "/api/cron") || under(pathname, "/api/platform") || under(pathname, "/api/stripe/connect-webhook") || under(pathname, "/api/stripe/abonnement")) {
    const headers = new Headers(request.headers);
    headers.delete(TENANT_HEADER);
    return NextResponse.next({ request: { headers } });
  }

  // On this machine Google sends Tuli-konto's answer to localhost (it refuses app.localhost); on to
  // app.localhost, where the login was started (src/lib/auth/tuli-konto-rules.ts)
  const localCallback = localCallbackTarget(requestHost(request), pathname, process.env.NODE_ENV === "development");
  if (localCallback) return NextResponse.redirect(`${localCallback}${request.nextUrl.search}`);

  // The sign-up at app.tuli.no, and the platform's own panel for Tuli at app.tuli.no/drift
  // (src/app/drift, only PLATFORM_ADMIN_EMAILS: checked on the server in src/lib/drift/access.ts)
  if (isAppHost(normalizeHost(requestHost(request)))) {
    if (pathname === "/") return NextResponse.redirect(new URL("/start", request.url));
    // /api/auth is Tuli-konto here (src/lib/auth/tuli-konto.ts), for «Fortsett med Google»
    const isDrift = under(pathname, "/drift");
    // /logg-inn: «Logg inn» on tuli.no, on to the business's admin (src/app/logg-inn, Ryan 2026-11-27).
    // /api/stripe/oauth: back from Stripe when a business connects its own Stripe account (src/lib/stripe/oauth.ts)
    // /docs: the open documentation of the platform, for people and AI assistants (src/app/docs, Ryan 2026-11-29)
    // /robots.txt and /sitemap.xml: for the documentation (src/lib/docs/crawl.ts)
    // /app and /api/app: the login of the Tuli app, and its session for the panel (src/lib/app/pass.ts)
    const isRootFile = pathname === "/robots.txt" || pathname === "/sitemap.xml";
    if (!isDrift && !isRootFile && !under(pathname, "/start") && !under(pathname, "/docs") && !under(pathname, "/api/start") && !under(pathname, "/api/auth") && !under(pathname, "/api/stripe/oauth") && !under(pathname, "/logg-inn") && !under(pathname, "/app") && !under(pathname, "/api/app")) return notFound();
    const headers = new Headers(request.headers);
    headers.delete(TENANT_HEADER);
    const response = NextResponse.next({ request: { headers } });
    if (isDrift) response.headers.set("x-robots-tag", "noindex, nofollow");
    return response;
  }

  const started = performance.now();
  let tenant = await findTenantByHost(requestHost(request));
  // An address of a function that looks switched off: it may have been switched on a moment ago, on
  // another instance, so the register is asked before the address is closed
  if (tenant && !isPathEnabled(pathname, tenant.modules)) tenant = (await recheckTenant(tenant.id).catch(() => null)) ?? tenant;
  timing.tenantMs = performance.now() - started;
  if (!tenant) return notFound();

  // Old addresses the business has sent on (settings.redirects, Ryan 2026-11-26). Never the admin or the API
  const isRootFile = pathname === "/robots.txt" || pathname === "/sitemap.xml";
  const isSitePath = !under(pathname, "/admin") && !under(pathname, "/api") && !isRootFile;
  const moved = isSitePath ? redirectFor(pathname, tenant.settings.redirects, request.nextUrl.search) : null;
  if (moved) return NextResponse.redirect(new URL(moved, request.url), 308);

  const headers = new Headers(request.headers);
  headers.set(TENANT_HEADER, tenant.id);
  headers.delete(HIDDEN_HEADER);
  // The address, for the role check on the admin's pages and actions (src/lib/auth/admin.ts)
  headers.set(PATH_HEADER, pathname);

  const isAdmin = under(pathname, "/admin");
  const isApi = under(pathname, "/api");
  const enabled = isPathEnabled(pathname, tenant.modules);
  if (!enabled && isAdmin) return NextResponse.redirect(new URL("/admin", request.url));
  if (!enabled && isApi) return NextResponse.json({ error: "Ikke slått på for denne bedriften" }, { status: 404 });
  const loginUrl = isAdmin ? "/admin/logg-inn" : "/konto/logg-inn";
  const needsSession =
    (isAdmin || under(pathname, "/konto")) && !under(pathname, loginUrl) && !under(pathname, "/konto/glemt-passord");

  let session: NextResponse | null = null;
  // Tuli's people who came in from the platform's panel («Åpne admin», src/lib/auth/drift-pass.ts):
  // the admin only, never a customer's /konto. getAdmin checks the same cookie again.
  const fromDrift =
    isAdmin &&
    needsSession &&
    !!verifyDriftSession(request.cookies.get(DRIFT_COOKIE)?.value, process.env.PLATFORM_AUTH_SECRET?.trim(), {
      bedrift: tenant.id,
      allowed: (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
    });
  // The Tuli app (src/lib/app/pass.ts): its cookie on this business's address. getAdmin checks the
  // phone's row and the e-mail's access again; here only that the cookie is real and for this business.
  const fromApp =
    isAdmin &&
    needsSession &&
    !fromDrift &&
    !!verifyAppSession(request.cookies.get(APP_COOKIE)?.value, process.env.PLATFORM_AUTH_SECRET?.trim(), { bedrift: tenant.id });
  if (needsSession && !fromDrift && !fromApp) {
    // The business's own Neon Auth (its keys in the register)
    const auth = await authForTenant(tenant.id, { host: requestHost(request), readHeaders: async () => request.headers });
    if (!auth) return NextResponse.redirect(new URL(loginUrl, request.url));
    const checked = await auth.middleware({ loginUrl })(new NextRequest(request, { headers }));
    // To the login page (or OAuth): nothing more to do
    if (checked.status >= 300 && checked.status < 400) return checked;
    session = checked;
    // A login started from the app ends in the admin, like every login: on to the pass for the app
    // (src/app/api/app/pass/route.ts), which clears the mark
    if (isAdmin && request.cookies.has(APP_START_COOKIE)) return NextResponse.redirect(new URL("/api/app/pass", request.url));
  }

  // Functions the business hides from its visitors while it builds them (Ryan 2026-11-29): their pages
  // answer as switched off, and the pages and the API leave them out (getTenant). Not in the owner's preview:
  // the signed cookie from /api/forhandsvisning here (src/lib/tenant/preview-pass.ts), draftMode() on the server.
  // The header is set for the pages and a function's own API (/api/products), never for the admin or the shared
  // API (payments, webhooks), which must keep working while the function is hidden; the server lets the preview
  // see past it.
  const hidden = (tenant.settings.hiddenOnSite ?? []).filter((m) => tenant.modules[m as keyof typeof tenant.modules]);
  const previewing = verifyPreview(request.cookies.get(PREVIEW_COOKIE)?.value, process.env.PLATFORM_AUTH_SECRET, tenant.id);
  if (hidden.length && !isAdmin && !isRootFile && (!isApi || modulesForPath(pathname).length > 0)) headers.set(HIDDEN_HEADER, hidden.join(","));

  // Shared routes: the admin, the API, and robots.txt / sitemap.xml (src/app/robots.ts, sitemap.ts)
  if (isAdmin || isApi || isRootFile) return session ?? NextResponse.next({ request: { headers } });

  // Its pages in the shared template (src/app/sites/[tenant])
  const shown = enabled && (previewing || !modulesForPath(pathname).some((m) => hidden.includes(m)));
  const url = request.nextUrl.clone();
  // A module that is off: the site's own 404 page (with its header and footer). No page from
  // Admin → Sider can have this address, so src/app/sites/[tenant]/(shop)/[side] answers 404.
  url.pathname = shown ? `/sites/${tenant.id}${pathname === "/" ? "" : pathname}` : `/sites/${tenant.id}/_ikke-slatt-pa`;
  // 404 for a module that is off (pages that do not exist answer 200 with a noindex 404 page,
  // because the page has already started streaming when it finds out)
  const response = NextResponse.rewrite(url, { request: { headers }, status: shown ? undefined : 404 });

  // Keep what the session check added: refreshed cookies and the session headers for the page
  if (session) {
    for (const [key, value] of session.headers) {
      if (key === "set-cookie" || key === "x-middleware-next") continue;
      response.headers.set(key, value);
    }
    for (const cookie of session.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  }
  return response;
}

export const config = {
  // Everything except Next's own files and the platform's own pictures (public/tuli). Other addresses with a file
  // name come in too, because a business may send them on (isFilePath above), and because
  // on Vercel the page data of a page has an address of its own (/sites/linde/kontakt.segments/….rsc), which is closed above.
  matcher: ["/((?!_next/static|_next/image|_vercel/|tuli/).*)"],
};
