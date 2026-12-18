import { requireAdmin } from "@/lib/auth/admin";
import { csvCell } from "@/lib/csv";
import { listSubscribers } from "@/lib/admin/subscribers";

// Everyone on the newsletter list as CSV, for importing in an e-mail tool. Admins only.
export async function GET() {
  try {
    await requireAdmin("/admin/kunder");
  } catch {
    return new Response("Ikke tilgang", { status: 403 });
  }
  const rows = (await listSubscribers()).filter((s) => !s.unsubscribedAt);
  const cell = csvCell;
  const date = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(d);
  const csv = ["e-post,navn,påmeldt,kilde", ...rows.map((s) => [cell(s.email), cell(s.name), date(s.subscribedAt), cell(s.source)].join(","))].join("\n");
  return new Response(`﻿${csv}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nyhetsbrev-${date(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
