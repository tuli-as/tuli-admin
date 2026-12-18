import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { reportDownload, searchPhotos } from "@/lib/unsplash";

// The photo search in the website editor (src/lib/unsplash.ts). Only for an admin of the business.

export const dynamic = "force-dynamic";

/** ?q=frisør → photos */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Ikke tilgang" }, { status: 401 });
  }
  try {
    const page = Math.max(1, Math.min(10, Number(request.nextUrl.searchParams.get("side")) || 1));
    return NextResponse.json({ photos: await searchPhotos(request.nextUrl.searchParams.get("q") ?? "", page) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Noe gikk galt." }, { status: 502 });
  }
}

/** A photo was chosen: tell Unsplash */
export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Ikke tilgang" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { downloadLocation?: unknown };
  if (typeof body.downloadLocation === "string") await reportDownload(body.downloadLocation);
  return NextResponse.json({ ok: true });
}
