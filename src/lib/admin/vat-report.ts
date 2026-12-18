import "server-only";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { orderVat, type OrderVat } from "@/lib/vat";
import { fillStripeFees } from "@/lib/stripe/fees";

// MVA report for the accountant: sales in the online shop per MVA term (two months), month or
// year. A sale counts when it is paid; a cancelled (refunded) order is a credit in the period it
// was cancelled, so a report already sent in stays correct. Dates are Norwegian time.

export interface Period {
  /** "2026-T5" (term), "2026-10" (month) or "2026" (year) */
  key: string;
  label: string;
  /** First day, and the day after the last (YYYY-MM-DD) */
  from: string;
  to: string;
}

const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const pad = (n: number) => String(n).padStart(2, "0");
const firstOf = (year: number, month: number) => (month > 12 ? `${year + 1}-01-01` : `${year}-${pad(month)}-01`);

/** Today's date in Norway, as YYYY-MM-DD */
export const osloToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(now);

export function parsePeriod(key: string | undefined): Period | null {
  const term = key?.match(/^(\d{4})-T([1-6])$/);
  if (term) {
    const year = Number(term[1]);
    const t = Number(term[2]);
    const month = t * 2 - 1;
    return { key: key!, label: `${t}. termin ${year} (${MONTHS[month - 1]}–${MONTHS[month]})`, from: firstOf(year, month), to: firstOf(year, month + 2) };
  }
  const month = key?.match(/^(\d{4})-(\d{2})$/);
  if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12) {
    const year = Number(month[1]);
    const m = Number(month[2]);
    return { key: key!, label: `${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)} ${year}`, from: firstOf(year, m), to: firstOf(year, m + 1) };
  }
  const year = key?.match(/^(\d{4})$/);
  if (year) return { key: key!, label: `Hele ${year[1]}`, from: `${year[1]}-01-01`, to: `${Number(year[1]) + 1}-01-01` };
  return null;
}

/** The MVA term we are in now */
export function currentTermKey(now = new Date()): string {
  const [year, month] = osloToday(now).split("-").map(Number);
  return `${year}-T${Math.ceil(month / 2)}`;
}

/** Periods to choose from: terms and months back to the start of last year, and the years */
export function periodOptions(now = new Date()): { group: string; periods: Period[] }[] {
  const [year, month] = osloToday(now).split("-").map(Number);
  const term = Math.ceil(month / 2);
  const terms: Period[] = [];
  const months: Period[] = [];
  for (let y = year; y >= year - 1; y--) {
    for (let t = y === year ? term : 6; t >= 1; t--) terms.push(parsePeriod(`${y}-T${t}`)!);
    for (let m = y === year ? month : 12; m >= 1; m--) months.push(parsePeriod(`${y}-${pad(m)}`)!);
  }
  return [
    { group: "Terminer", periods: terms },
    { group: "Måneder", periods: months },
    { group: "År", periods: [parsePeriod(String(year))!, parsePeriod(String(year - 1))!] },
  ];
}

export interface ReportRow extends OrderVat {
  kind: "sale" | "credit";
  /** An order in the shop, or a course sign-up (docs/kurs.md) */
  source?: "ordre" | "kurs";
  /** The order's id, or the sign-up's for a course */
  orderId: number;
  /** When it was paid, or cancelled for a credit */
  date: Date;
  name: string;
  email: string;
  discountOre: number;
  discountCode: string;
  giftCardOre: number;
  giftCardCode: string;
  /** Paid by card, Klarna … (Stripe) or Vipps */
  paidOre: number;
  provider: "stripe" | "vipps";
  /** Stripe payment id or Vipps reference */
  paymentId: string;
  /** Stripe's fee; null for Vipps, or when Stripe has not settled it yet */
  feeOre: number | null;
}

export interface ReportSum {
  count: number;
  goodsOre: number;
  shippingOre: number;
  salesOre: number;
  netOre: number;
  vatOre: number;
  giftCardOre: number;
  paidOre: number;
  /** The part of paidOre paid with Vipps (the rest through Stripe) */
  vippsOre: number;
  /** Stripe fees (a credit keeps its fee: Stripe does not give it back on a refund) */
  feeOre: number;
  /** Basis and MVA per rate (25, 15) */
  byRate: Record<number, { netOre: number; vatOre: number }>;
}

export interface VatReport {
  period: Period;
  rows: ReportRow[];
  sales: ReportSum;
  credits: ReportSum;
  /** Sales minus credits: what goes in the MVA return */
  total: ReportSum;
  giftCards: {
    /** Bought online in the period: outside MVA when sold */
    sold: { code: string; amountOre: number; date: Date; paymentId: string; feeOre: number | null }[];
    soldOre: number;
    /** Stripe fees on the gift cards sold */
    feeOre: number;
    /** Gift cards sold where Stripe has no fee yet */
    feeMissing: number;
    usedInShopOre: number;
    usedInClinicOre: number;
  };
}

const empty = (): ReportSum => ({
  count: 0,
  goodsOre: 0,
  shippingOre: 0,
  salesOre: 0,
  netOre: 0,
  vatOre: 0,
  giftCardOre: 0,
  paidOre: 0,
  vippsOre: 0,
  feeOre: 0,
  byRate: { 25: { netOre: 0, vatOre: 0 }, 15: { netOre: 0, vatOre: 0 } },
});

function add(sum: ReportSum, row: ReportRow, sign: 1 | -1) {
  sum.count += 1;
  sum.goodsOre += sign * row.goodsOre;
  sum.shippingOre += sign * row.shippingOre;
  sum.salesOre += sign * row.salesOre;
  sum.netOre += sign * row.netOre;
  sum.vatOre += sign * row.vatOre;
  sum.giftCardOre += sign * row.giftCardOre;
  sum.paidOre += sign * row.paidOre;
  if (row.provider === "vipps") sum.vippsOre += sign * row.paidOre;
  // Fees are a cost of the sale only; refunding does not return them
  if (row.kind === "sale") sum.feeOre += row.feeOre ?? 0;
  for (const part of row.byRate) {
    const r = (sum.byRate[part.rate] ??= { netOre: 0, vatOre: 0 });
    r.netOre += sign * part.netOre;
    r.vatOre += sign * part.vatOre;
  }
}

/** `column` falls in the period, in Norwegian time */
const inPeriod = (column: unknown, p: Period) =>
  sql`(${column} at time zone 'Europe/Oslo') >= ${p.from}::timestamp and (${column} at time zone 'Europe/Oslo') < ${p.to}::timestamp`;

export async function vatReport(period: Period): Promise<VatReport> {
  const db = getDb();
  const o = schema.orders;
  const [paid, cancelled, sold, uses] = await Promise.all([
    db.select().from(o).where(and(isNotNull(o.paidAt), inPeriod(o.paidAt, period))).orderBy(asc(o.paidAt)),
    db.select().from(o).where(and(isNotNull(o.paidAt), isNotNull(o.cancelledAt), inPeriod(o.cancelledAt, period))).orderBy(asc(o.cancelledAt)),
    db
      .select()
      .from(schema.giftCards)
      .where(and(eq(schema.giftCards.source, "nett"), isNotNull(schema.giftCards.paidAt), inPeriod(schema.giftCards.paidAt, period)))
      .orderBy(asc(schema.giftCards.paidAt)),
    db
      .select({ place: schema.giftCardUses.place, amountOre: sql<number>`coalesce(sum(${schema.giftCardUses.amountOre}), 0)::int` })
      .from(schema.giftCardUses)
      .where(inPeriod(schema.giftCardUses.createdAt, period))
      .groupBy(schema.giftCardUses.place),
  ]);

  // The order lines carry each product's MVA rate
  const orderIds = [...new Set([...paid, ...cancelled].map((r) => r.id))];
  const lines = orderIds.length
    ? await db.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, orderIds))
    : [];
  const linesFor = (id: number) => lines.filter((l) => l.orderId === id);

  // Stripe fees not stored yet are fetched now and kept
  const missing = [
    ...paid
      .filter((r) => r.paymentProvider === "stripe" && r.stripePaymentIntentId && r.stripeFeeOre == null)
      .map((r) => ({ table: "orders" as const, id: r.id, paymentIntentId: r.stripePaymentIntentId! })),
    ...sold
      .filter((c) => c.stripePaymentIntentId && c.stripeFeeOre == null)
      .map((c) => ({ table: "giftCards" as const, id: c.id, paymentIntentId: c.stripePaymentIntentId! })),
  ];
  const fetched = await fillStripeFees(missing);
  const feeOf = (fee: number | null, paymentIntentId: string | null) =>
    fee ?? (paymentIntentId ? (fetched.get(paymentIntentId) ?? null) : null);

  const toRow = (order: typeof o.$inferSelect, kind: ReportRow["kind"]): ReportRow => ({
    kind,
    orderId: order.id,
    date: kind === "sale" ? order.paidAt! : order.cancelledAt!,
    name: order.name,
    email: order.email,
    discountOre: order.discountOre,
    discountCode: order.discountCode,
    giftCardOre: order.giftCardOre,
    giftCardCode: order.giftCardCode,
    paidOre: order.totalOre,
    provider: order.paymentProvider,
    paymentId: order.paymentProvider === "vipps" ? order.vippsReference : (order.stripePaymentIntentId ?? ""),
    feeOre: order.paymentProvider === "stripe" ? feeOf(order.stripeFeeOre, order.stripePaymentIntentId) : null,
    ...orderVat({ ...order, items: linesFor(order.id) }),
  });

  // Courses paid online in the period, and the money given back as credits (docs/kurs.md)
  const cs = schema.courseSignups;
  const [coursePaid, courseRefunded] = await Promise.all([
    db.select().from(cs).where(and(isNotNull(cs.paidAt), sql`${cs.paidOre} > 0`, inPeriod(cs.paidAt, period))),
    db.select().from(cs).where(and(sql`${cs.refundedOre} > 0`, isNotNull(cs.cancelledAt), inPeriod(cs.cancelledAt, period))),
  ]).catch(() => [[], []] as [(typeof cs.$inferSelect)[], (typeof cs.$inferSelect)[]]);
  const courseRow = (s: typeof cs.$inferSelect, kind: ReportRow["kind"]): ReportRow => {
    const gross = kind === "sale" ? s.paidOre : s.refundedOre;
    const vatOre = s.vatRate > 0 ? Math.round((gross * s.vatRate) / (100 + s.vatRate)) : 0;
    return {
      kind,
      source: "kurs",
      orderId: s.id,
      date: kind === "sale" ? s.paidAt! : s.cancelledAt!,
      name: `${s.customerName} · ${s.courseTitle}`,
      email: s.customerEmail,
      discountOre: 0,
      discountCode: "",
      giftCardOre: 0,
      giftCardCode: "",
      paidOre: gross,
      provider: "stripe",
      paymentId: s.stripePaymentIntentId ?? "",
      feeOre: null,
      goodsOre: gross,
      shippingOre: 0,
      salesOre: gross,
      netOre: gross - vatOre,
      vatOre,
      byRate: [{ rate: s.vatRate, grossOre: gross, netOre: gross - vatOre, vatOre }],
    };
  };

  const rows = [...paid.map((r) => toRow(r, "sale")), ...cancelled.map((r) => toRow(r, "credit")), ...coursePaid.map((s) => courseRow(s, "sale")), ...courseRefunded.map((s) => courseRow(s, "credit"))].sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );
  const sales = empty();
  const credits = empty();
  const total = empty();
  for (const row of rows) {
    add(row.kind === "sale" ? sales : credits, row, 1);
    add(total, row, row.kind === "sale" ? 1 : -1);
  }
  total.count = sales.count;

  const soldCards = sold.map((c) => ({
    code: c.code,
    amountOre: c.amountOre,
    date: c.paidAt!,
    paymentId: c.stripePaymentIntentId ?? "",
    feeOre: feeOf(c.stripeFeeOre, c.stripePaymentIntentId),
  }));

  return {
    period,
    rows,
    sales,
    credits,
    total,
    giftCards: {
      sold: soldCards,
      soldOre: soldCards.reduce((sum, c) => sum + c.amountOre, 0),
      feeOre: soldCards.reduce((sum, c) => sum + (c.feeOre ?? 0), 0),
      feeMissing: soldCards.filter((c) => c.feeOre == null).length,
      usedInShopOre: uses.find((u) => u.place === "nettbutikk")?.amountOre ?? 0,
      usedInClinicOre: uses.find((u) => u.place === "klinikk")?.amountOre ?? 0,
    },
  };
}
