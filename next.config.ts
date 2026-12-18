import type { NextConfig } from "next";

// Test addresses are never indexed: *.vercel.app (previews and the project address) and
// *.localhost. Each business's own domain is (robots.txt per business: src/app/robots.ts).
const testHost = "(.+\\.)?(vercel\\.app|localhost)";

/**
 * The Vercel Blob stores images may be optimized from (security review 2026-12-16, finding 19): with any
 * store allowed, anyone could have their own images served and resized through a business's address.
 * BLOB_IMAGE_HOSTS lists the stores the businesses use (comma separated, e.g.
 * «abc123.public.blob.vercel-storage.com»; a new business with its own store is added there). Without it,
 * as before: every store (an installation of its own, and locally).
 */
function blobImageHosts(): string[] {
  const listed = (process.env.BLOB_IMAGE_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const bad = listed.filter((h) => !/^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/.test(h));
  if (bad.length) throw new Error(`BLOB_IMAGE_HOSTS has addresses that are not Blob stores: ${bad.join(", ")}`);
  return listed.length ? listed : ["*.public.blob.vercel-storage.com"];
}

const nextConfig: NextConfig = {
  // The rules for agents are in CLAUDE.md; without this and agentUpgrade below, `next dev` writes an AGENTS.md of its own
  agentRules: false,
  // The sign-up migrates the new business's database (src/lib/tenant/provision.ts), so the
  // migration files must be in the functions that run it; Next only takes along what is imported.
  // A plugin's own migrations also run when it is switched on in the admin (docs/plugins.md, fase 5).
  outputFileTracingIncludes: {
    "/start": ["./drizzle/**/*", "./src/plugins/*/drizzle/**/*"],
    "/start/google": ["./drizzle/**/*", "./src/plugins/*/drizzle/**/*"],
    "/admin/**": ["./src/plugins/*/drizzle/**/*"],
  },
  experimental: {
    // There is no shared root layout (each business and the admin have their own), so addresses
    // that match no page at all are answered by src/app/global-not-found.tsx
    globalNotFound: true,
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [
      {
        // Product images imported from a Shopify store, until they are copied to the business's own store
        // (Admin → «Flytt bildene», src/app/admin/(beskyttet)/bilder-actions.ts). Can be removed when no business has
        // Shopify images left; a product image from a host not listed here makes its page fail.
        protocol: "https",
        hostname: "cdn.shopify.com",
      },
      {
        // Photos chosen from Unsplash in the website editor (src/lib/unsplash.ts)
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      // Images uploaded in the admin (Vercel Blob): only the businesses' own stores
      ...blobImageHosts().map((hostname) => ({ protocol: "https" as const, hostname })),
      // Instagram's images (cdninstagram.com, fbcdn.net) are not here (2026-12-17): the Instagram block shows them as
      // they are (`unoptimized`), so the image service cannot be used to fetch any image on Meta's servers.
    ],
  },

  async headers() {
    // Sikkerhetsgjennomgangen 2026-12-16: the admin, the customer account and the platform's panel can only be shown
    // in a frame on the same site (the builder shows the website in one), so another site cannot lay them under its
    // own buttons. nosniff and a referrer that stops at the address everywhere. A full Content-Security-Policy waits:
    // it needs the scripts from Stripe, Vipps, maps and analytics listed first.
    const noFraming = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      ...["/admin", "/admin/:path*", "/konto", "/konto/:path*", "/drift", "/drift/:path*"].map((source) => ({ source, headers: noFraming })),
      {
        source: "/:path*",
        has: [{ type: "host", value: testHost }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
