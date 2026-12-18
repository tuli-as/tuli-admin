import { NextResponse } from "next/server";
import { customerGate } from "@/lib/live/gate";
import { hasModule } from "@/lib/tenant/context";
import { getProducts } from "../../../api/catalog";

export async function GET() {
  try {
    // Not before the website is open, except for the owner in the preview (src/lib/live/gate.ts)
    const closed = await customerGate();
    if (closed) return NextResponse.json({ error: closed }, { status: 404 });
    // Hidden from the visitors while the business builds it (settings.hiddenOnSite; the proxy says so)
    if (!(await hasModule("shop"))) return NextResponse.json({ error: "Ikke slått på for denne bedriften" }, { status: 404 });
    const products = await getProducts();
    return NextResponse.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    return NextResponse.json({ error: "Kunne ikke hente produkter" }, { status: 500 });
  }
}

// Product changes go through the admin, which needs a login first.
// Until admin auth exists, refuse all writes instead of leaving the database open.
function adminNotReady() {
  return NextResponse.json(
    { error: "Endring av produkter krever admin-innlogging, som ikke er satt opp ennå." },
    { status: 401 }
  );
}

export const POST = adminNotReady;
export const PUT = adminNotReady;
export const DELETE = adminNotReady;
