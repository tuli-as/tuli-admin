import { adminFor } from "@/lib/auth/admin";
import { csvCell } from "@/lib/csv";
import { currentTermKey, osloToday, parsePeriod, vatReport } from "@/lib/admin/vat-report";
import { VAT_RATES, VAT_RETURN_CODES } from "@/lib/vat";
import { getTenantId } from "@/lib/tenant/context";

// The MVA report as CSV for the accountant: one line per sale, credit and gift card sold, then
// the totals. Semicolon separated with decimal commas and a BOM, so Excel opens it correctly.

export const dynamic = "force-dynamic";

const cell = csvCell;
const amount = (ore: number) => (ore / 100).toFixed(2).replace(".", ",");

export async function GET(request: Request) {
  if (!(await adminFor("/admin/rapport"))) return new Response("Unauthorized", { status: 401 });
  const key = new URL(request.url).searchParams.get("periode") ?? undefined;
  const period = parsePeriod(key) ?? parsePeriod(currentTermKey())!;
  const report = await vatReport(period);

  const header = [
    "Type",
    "Ordre",
    "Dato",
    "Kunde",
    "E-post",
    "Varer inkl. mva. (etter rabatt)",
    "Rabatt",
    "Rabattkode",
    "Frakt inkl. mva.",
    "Sum inkl. mva.",
    "Grunnlag ekskl. mva.",
    "Mva. totalt",
    ...VAT_RATES.flatMap((rate) => [`Grunnlag ${rate} % (kode ${VAT_RETURN_CODES[rate]})`, `Mva. ${rate} %`]),
    "Betalt med gavekort",
    "Gavekort",
    "Betalt (kort/Vipps)",
    "Betalingsmåte",
    "Betaling-ID (Stripe/Vipps)",
    "Stripe-gebyr",
  ];
  const rows: string[][] = report.rows.map((r) => {
    const s = r.kind === "credit" ? -1 : 1;
    return [
      r.kind === "credit" ? "Kreditering" : "Salg",
      String(r.orderId),
      osloToday(r.date),
      r.name,
      r.email,
      amount(s * r.goodsOre),
      amount(s * r.discountOre),
      r.discountCode,
      amount(s * r.shippingOre),
      amount(s * r.salesOre),
      amount(s * r.netOre),
      amount(s * r.vatOre),
      ...VAT_RATES.flatMap((rate) => {
        const part = r.byRate.find((p) => p.rate === rate);
        return [amount(s * (part?.netOre ?? 0)), amount(s * (part?.vatOre ?? 0))];
      }),
      amount(s * r.giftCardOre),
      r.giftCardCode,
      amount(s * r.paidOre),
      r.provider === "vipps" ? "Vipps" : "Stripe",
      r.paymentId,
      // Fees are not returned on a refund, so a credit has none
      r.kind === "sale" && r.feeOre != null ? amount(r.feeOre) : "",
    ];
  });
  for (const card of report.giftCards.sold) {
    rows.push([
      "Gavekort solgt (uten mva.)",
      "",
      osloToday(card.date),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      amount(0),
      ...VAT_RATES.flatMap(() => ["", ""]),
      "",
      card.code,
      amount(card.amountOre),
      "Stripe",
      card.paymentId,
      card.feeOre != null ? amount(card.feeOre) : "",
    ]);
  }
  const t = report.total;
  rows.push([]);
  rows.push([
    `Sum ${period.label}`,
    "",
    "",
    "",
    "",
    amount(t.goodsOre),
    "",
    "",
    amount(t.shippingOre),
    amount(t.salesOre),
    amount(t.netOre),
    amount(t.vatOre),
    ...VAT_RATES.flatMap((rate) => [amount(t.byRate[rate]?.netOre ?? 0), amount(t.byRate[rate]?.vatOre ?? 0)]),
    amount(t.giftCardOre),
    "",
    amount(t.paidOre),
    `Vipps ${amount(t.vippsOre)}`,
    "",
    amount(t.feeOre),
  ]);
  if (report.giftCards.sold.length > 0) {
    rows.push([
      "Sum gavekort solgt (uten mva.)",
      ...Array.from({ length: 10 }, () => ""),
      amount(0),
      ...VAT_RATES.flatMap(() => ["", ""]),
      "",
      "",
      amount(report.giftCards.soldOre),
      "Stripe",
      "",
      amount(report.giftCards.feeOre),
    ]);
  }

  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${await getTenantId()}-mva-${period.key}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
