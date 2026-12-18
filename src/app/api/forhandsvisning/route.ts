import { cookies, draftMode } from "next/headers";
import { PREVIEW_COOKIE, PREVIEW_SECONDS, signPreview } from "@/lib/tenant/preview-pass";
import { getTenantId } from "@/lib/tenant/context";
import { localPath } from "@/lib/safe-path";
import type { NextRequest } from "next/server";
import { getAdmin } from "@/lib/auth/admin";

// Opens the owner's preview of the website (src/lib/tenant/preview.ts): switches on draft mode in this
// browser and goes to the page asked for. Only for an admin of the business; anyone else is sent to the
// login. «?av=1» switches the preview off again.

export const dynamic = "force-dynamic";

/** A path on this site, never another address */
function safePath(value: string | null): string {
  const path = localPath(value, "/");
  return path.startsWith("/api/") || path.startsWith("/admin") ? "/" : path;
}

/**
 * To a path on the address the browser is on. Relative on purpose: the address in the request is not
 * always the business's own (on this machine it is plain localhost, which is another business).
 */
const to = (path: string) => new Response(null, { status: 307, headers: { Location: path, "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const draft = await draftMode();
  if (url.searchParams.get("av")) {
    draft.disable();
    (await cookies()).delete(PREVIEW_COOKIE);
    return to("/admin/nettside");
  }
  if (!(await getAdmin())) return to("/admin/logg-inn");
  draft.enable();
  // The proxy's own check of the preview (src/lib/tenant/preview-pass.ts)
  const key = process.env.PLATFORM_AUTH_SECRET;
  if (key && key.length >= 32) {
    (await cookies()).set(PREVIEW_COOKIE, signPreview(await getTenantId(), key), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: PREVIEW_SECONDS });
  }
  return to(safePath(url.searchParams.get("sti")));
}
