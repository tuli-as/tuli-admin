import { adminFor } from "@/lib/auth/admin";
import { csvCell } from "@/lib/csv";
import { listAllCustomers } from "@/lib/admin/customers";
import { getTenantId } from "@/lib/tenant/context";

// Club members (everyone who has agreed to offers by e-mail) as CSV, semicolon separated with
// BOM so Excel opens Norwegian letters correctly. Can be imported in an e-mail tool.

export const dynamic = "force-dynamic";

const cell = csvCell;

export async function GET() {
  if (!(await adminFor("/admin/kunder"))) return new Response("Unauthorized", { status: 401 });
  const members = (await listAllCustomers()).filter((c) => c.member);
  const rows = [
    ["Navn", "E-post", "Medlem siden"],
    ...members.map((m) => [m.name, m.email, m.memberSince ? m.memberSince.toISOString().slice(0, 10) : ""]),
  ];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${await getTenantId()}-kundeklubb-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
