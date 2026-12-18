// Latest posts from the business's Instagram via the Instagram API with Instagram Login.
// Needs INSTAGRAM_ACCESS_TOKEN (per business, in the register): a long-lived token for its professional (business/creator)
// account. Long-lived tokens expire after 60 days unless refreshed:
//   GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<token>
// Without a token (or if the API fails) this returns [] and the page shows a plain follow link.

import { tenantSecret } from "@/lib/tenant/context";
export interface InstagramPost {
  id: string;
  permalink: string;
  imageUrl: string;
  caption: string;
  isVideo: boolean;
}

interface InstagramMedia {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
}

export async function getInstagramPosts(limit = 6): Promise<InstagramPost[]> {
  const token = await tenantSecret("INSTAGRAM_ACCESS_TOKEN");
  if (!token) return [];

  const params = new URLSearchParams({
    fields: "id,caption,media_type,media_url,thumbnail_url,permalink",
    limit: String(limit),
    access_token: token,
  });

  try {
    // Media URLs from Instagram's CDN expire, so refetch hourly.
    const res = await fetch(`https://graph.instagram.com/me/media?${params}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      console.error(`Instagram API ${res.status}: ${await res.text()}`);
      return [];
    }
    const { data } = (await res.json()) as { data: InstagramMedia[] };
    return data
      .map((m) => ({
        id: m.id,
        permalink: m.permalink,
        imageUrl: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) ?? "",
        caption: m.caption ?? "",
        isVideo: m.media_type === "VIDEO",
      }))
      .filter((p) => p.imageUrl);
  } catch (error) {
    console.error("Instagram API request failed", error);
    return [];
  }
}
