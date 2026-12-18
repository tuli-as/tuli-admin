import "server-only";

// Photos from Unsplash for the website editor (Ryan 2026-11-22). Tuli's own app at Unsplash
// (PLATFORM_UNSPLASH_ACCESS_KEY); without it the search is not offered. Unsplash's API guidelines: the
// photos are shown from Unsplash's own addresses (images.unsplash.com), the photographer is named with a
// link, and a download is reported when a photo is chosen. https://help.unsplash.com/en/articles/2511245

const API = "https://api.unsplash.com";

export const hasUnsplash = () => Boolean(process.env.PLATFORM_UNSPLASH_ACCESS_KEY);

export interface UnsplashPhoto {
  id: string;
  /** For the grid in the editor */
  thumb: string;
  /** For the website: wide enough for a hero, made smaller by Unsplash */
  url: string;
  alt: string;
  credit: { name: string; url: string };
  /** Reported to Unsplash when the photo is chosen */
  downloadLocation: string;
}

interface ApiPhoto {
  id: string;
  alt_description: string | null;
  urls: { raw: string; small: string };
  links: { download_location: string };
  user: { name: string; username: string };
}

async function call(path: string): Promise<Response> {
  return fetch(`${API}${path}`, {
    headers: { Authorization: `Client-ID ${process.env.PLATFORM_UNSPLASH_ACCESS_KEY}`, "Accept-Version": "v1" },
    cache: "no-store",
  });
}

export async function searchPhotos(query: string, page = 1): Promise<UnsplashPhoto[]> {
  const q = query.trim().slice(0, 100);
  if (!q || !hasUnsplash()) return [];
  const res = await call(`/search/photos?${new URLSearchParams({ query: q, page: String(page), per_page: "24", content_filter: "high" })}`);
  if (!res.ok) throw new Error("Fikk ikke svar fra Unsplash. Prøv igjen om litt.");
  const data = (await res.json()) as { results: ApiPhoto[] };
  return data.results.map((p) => ({
    id: p.id,
    thumb: p.urls.small,
    url: `${p.urls.raw}&w=2000&q=80&auto=format&fit=crop`,
    alt: p.alt_description ?? "",
    credit: { name: p.user.name, url: `https://unsplash.com/@${p.user.username}` },
    downloadLocation: p.links.download_location,
  }));
}

/** Tells Unsplash a photo was chosen (required by the guidelines). Only Unsplash's own addresses. */
export async function reportDownload(downloadLocation: string): Promise<void> {
  if (!hasUnsplash() || !downloadLocation.startsWith(`${API}/photos/`)) return;
  await call(downloadLocation.slice(API.length)).catch(() => undefined);
}
