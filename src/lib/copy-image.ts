import "server-only";
import { put } from "@vercel/blob";
import { blobKey } from "@/lib/tenant/platform-keys";

// Copies an image from another site (e.g. Shopify's CDN) to our own Vercel Blob store, so it
// keeps working after the other site is gone.

const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function isShopifyImage(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith("cdn.shopify.com");
  } catch {
    return false;
  }
}

/** The new address, or null if the image could not be copied */
export async function copyImageToBlob(url: string, name: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
    const keys = await blobKey();
    if (!keys) return null;
    const blob = await put(`${keys.prefix}${name}.${EXTENSIONS[contentType] ?? "jpg"}`, await response.arrayBuffer(), {
      token: keys.token,
      access: "public",
      contentType,
      addRandomSuffix: true,
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    return blob.url;
  } catch (error) {
    console.error("[copy-image] could not copy", { url, error: String(error) });
    return null;
  }
}
