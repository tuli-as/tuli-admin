import { NextResponse } from "next/server";
import { isValidUnsubscribe, unsubscribe } from "@/lib/newsletter";

// One-click unsubscribe from the List-Unsubscribe header (RFC 8058): Gmail and Outlook POST
// here. A GET (someone opening the link) goes to the page where they confirm.

export const dynamic = "force-dynamic";

function params(request: Request) {
  const url = new URL(request.url);
  return { email: url.searchParams.get("e") ?? "", token: url.searchParams.get("t") ?? "" };
}

export async function POST(request: Request) {
  const { email, token } = params(request);
  if (!email || !await isValidUnsubscribe(email, token)) return NextResponse.json({ error: "Ugyldig lenke" }, { status: 400 });
  await unsubscribe(email);
  return NextResponse.json({ unsubscribed: true });
}

export async function GET(request: Request) {
  const { email, token } = params(request);
  const page = new URL("/nyhetsbrev/avmeld", request.url);
  page.searchParams.set("e", email);
  page.searchParams.set("t", token);
  return NextResponse.redirect(page);
}
