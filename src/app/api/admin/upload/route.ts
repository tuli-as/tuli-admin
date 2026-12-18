import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getAdmin } from "@/lib/auth/admin";
import { blobKey } from "@/lib/tenant/platform-keys";

// Issues short-lived tokens so the admin can upload product images straight from the
// browser to Vercel Blob (no file size limit from our server). Admins only.
// Uses the business's own Blob store (BLOB_READ_WRITE_TOKEN in the register), or for a business
// that signed up itself Tuli's shared store, in a folder of its own (src/lib/tenant/platform-keys.ts).

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
// Short videos for the website's sections (Ryan 2026-11-22), in a folder of their own; longer ones go on
// YouTube or Vimeo, which the builder takes a link to
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function POST(request: Request) {
  const blob = await blobKey();
  const token = blob?.token;
  if (!blob || !token) {
    return NextResponse.json({ error: "Bildelagring er ikke satt opp ennå." }, { status: 503 });
  }

  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      token,
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!(await getAdmin())) throw new Error("Ikke tilgang");
        // Product images and the website's images; in the shared store only in the business's own folder
        const rest = blob.prefix && pathname.startsWith(blob.prefix) ? pathname.slice(blob.prefix.length) : blob.prefix ? null : pathname;
        // …and the photos of the staff for the booking (Ryan 2026-11-30)
        if (rest === null || !(rest.startsWith("produkter/") || rest.startsWith("nettside/") || rest.startsWith("behandlere/"))) throw new Error("Ugyldig filsti");
        const video = rest.startsWith("nettside/video/");
        return {
          allowedContentTypes: video ? ["video/mp4", "video/webm", "video/quicktime"] : ["image/jpeg", "image/png", "image/webp", "image/avif"],
          maximumSizeInBytes: video ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 365,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Opplasting feilet";
    return NextResponse.json({ error: message }, { status: message === "Ikke tilgang" ? 403 : 400 });
  }
}
