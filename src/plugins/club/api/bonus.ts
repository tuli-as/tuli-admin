import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BonusKind } from "@/db/schema";
import { getSetting, setSetting } from "@/lib/settings";
import { DEFAULT_BONUS_SETTINGS, type BonusSettings } from "../shared/bonus-rules";

// Members' bonus: the ledger in bonus_transactions and the rules in app_settings. The rules
// themselves (how much, when it can be used) are in bonus-rules.ts.

const SETTINGS_KEY = "bonus-settings";
const t = schema.bonusTransactions;

export async function getBonusSettings(): Promise<BonusSettings> {
  try {
    const raw = await getSetting(SETTINGS_KEY);
    return raw ? { ...DEFAULT_BONUS_SETTINGS, ...(JSON.parse(raw) as Partial<BonusSettings>) } : DEFAULT_BONUS_SETTINGS;
  } catch {
    return DEFAULT_BONUS_SETTINGS;
  }
}

export const saveBonusSettings = (settings: BonusSettings) => setSetting(SETTINGS_KEY, JSON.stringify(settings));

export async function isActiveMember(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ leftAt: schema.clubMembers.leftAt })
    .from(schema.clubMembers)
    .where(eq(schema.clubMembers.userId, userId));
  return !!row && !row.leftAt;
}

export async function bonusBalance(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ sum: sql<number>`coalesce(sum(${t.amountOre}), 0)::int` })
    .from(t)
    .where(eq(t.userId, userId));
  return row?.sum ?? 0;
}

export type BonusTransaction = typeof schema.bonusTransactions.$inferSelect;

export async function bonusHistory(userId: string, limit = 30): Promise<BonusTransaction[]> {
  return getDb().select().from(t).where(eq(t.userId, userId)).orderBy(desc(t.createdAt), desc(t.id)).limit(limit);
}

/** The bonus picture for a customer: rules, membership and balance */
export async function bonusForCustomer(userId: string) {
  const [settings, member, balanceOre] = await Promise.all([getBonusSettings(), isActiveMember(userId), bonusBalance(userId)]);
  return { settings, member, balanceOre };
}

async function insertOnce(row: typeof t.$inferInsert) {
  await getDb().insert(t).values(row).onConflictDoNothing();
}

/**
 * When an order is made: the bonus it uses leaves the balance at once, and only if the balance is there. Under a
 * lock per member, so two orders opened at the same time cannot both use it (sikkerhetsgjennomgangen 2026-12-16).
 */
export async function holdBonusForOrder(userId: string, orderId: number, amountOre: number): Promise<boolean> {
  if (amountOre <= 0) return true;
  const lock = sql`select pg_advisory_xact_lock(hashtext(${`bonus:${userId}`}))`;
  const insert = sql`insert into ${t} (user_id, amount_ore, kind, order_id, note)
    select ${userId}, ${-amountOre}, 'use', ${orderId}, ${`Brukt på ordre ${orderId}`}
    where (select coalesce(sum(amount_ore), 0) from ${t} where user_id = ${userId}) >= ${amountOre}
    on conflict do nothing returning id`;
  const db = getDb() as unknown as {
    batch?: (q: unknown[]) => Promise<{ rows: unknown[] }[]>;
    transaction: <T>(fn: (tx: { execute: (q: unknown) => Promise<{ rows: unknown[] }> }) => Promise<T>) => Promise<T>;
    execute: (q: unknown) => unknown;
  };
  // Neon over http runs a batch as one transaction; the local database (node-postgres) has transactions
  const rows = db.batch
    ? (await db.batch([db.execute(lock), db.execute(insert)]))[1].rows
    : await db.transaction(async (tx) => {
        await tx.execute(lock);
        return (await tx.execute(insert)).rows;
      });
  return rows.length > 0;
}

/** An unpaid order that ended: the bonus it held is free again (paid later after all, recordBonusUse takes it) */
export async function releaseOrderBonus(orderId: number) {
  await getDb()
    .delete(t)
    .where(and(eq(t.orderId, orderId), eq(t.kind, "use")));
}

/** When an order is paid: the bonus it used leaves the balance (already done when the order was made) */
export async function recordBonusUse(order: { id: number; customerId: string | null; bonusOre: number }) {
  if (!order.customerId || order.bonusOre <= 0) return;
  await insertOnce({ userId: order.customerId, amountOre: -order.bonusOre, kind: "use", orderId: order.id, note: `Brukt på ordre ${order.id}` });
}

/** When an order is shipped: the bonus it gives is added (if the customer is still a member) */
export async function creditBonus(order: { id: number; customerId: string | null; bonusEarnOre: number }) {
  if (!order.customerId || order.bonusEarnOre <= 0) return;
  if (!(await isActiveMember(order.customerId))) return;
  await insertOnce({ userId: order.customerId, amountOre: order.bonusEarnOre, kind: "earn", orderId: order.id, note: `Ordre ${order.id}` });
}

/** When a paid order is cancelled: bonus used comes back, bonus earned is taken back */
export async function reverseOrderBonus(orderId: number) {
  const rows = await getDb().select().from(t).where(eq(t.orderId, orderId));
  const of = (kind: BonusKind) => rows.find((r) => r.kind === kind);
  const use = of("use");
  if (use && !of("refund")) {
    await insertOnce({ userId: use.userId, amountOre: -use.amountOre, kind: "refund", orderId, note: `Ordre ${orderId} kansellert` });
  }
  const earn = of("earn");
  if (earn && !of("reverse")) {
    await insertOnce({ userId: earn.userId, amountOre: -earn.amountOre, kind: "reverse", orderId, note: `Ordre ${orderId} kansellert` });
  }
}

/** By hand from the admin: positive gives, negative takes */
export async function adjustBonus(userId: string, amountOre: number, note: string, by: string) {
  await getDb().insert(t).values({ userId, amountOre, kind: "adjust", note, createdBy: by });
}

/**
 * Unused bonus for members with no purchase (or other bonus activity) for the expiry period.
 * Run daily by the cron. Returns how many balances expired.
 */
export async function expireInactiveBonus(): Promise<number> {
  const { expiryMonths } = await getBonusSettings();
  if (expiryMonths <= 0) return 0;
  const { rows } = await getDb().execute<{ user_id: string; balance: number }>(sql`
    select user_id, sum(amount_ore)::int as balance
    from bonus_transactions
    group by user_id
    having sum(amount_ore) > 0
      and max(created_at) filter (where kind <> 'expire') < now() - make_interval(months => ${expiryMonths})`);
  for (const r of rows) {
    await getDb()
      .insert(t)
      .values({ userId: r.user_id, amountOre: -r.balance, kind: "expire", note: `Utløpt etter ${expiryMonths} måneder uten kjøp` });
  }
  return rows.length;
}

export interface BonusOverview {
  /** Unused bonus all members have together: what the business owes in discounts */
  outstandingOre: number;
  membersWithBalance: number;
  earned30Ore: number;
  used30Ore: number;
  recent: (BonusTransaction & { email: string; name: string })[];
  top: { userId: string; email: string; name: string; balanceOre: number }[];
}

export async function bonusOverview(): Promise<BonusOverview> {
  const db = getDb();
  const [[totals], [last30], recent, top] = await Promise.all([
    db.execute<{ outstanding: number; members: number }>(sql`
      select coalesce(sum(balance), 0)::int as outstanding, count(*) filter (where balance > 0)::int as members
      from (select sum(amount_ore) as balance from bonus_transactions group by user_id) b`).then((r) => r.rows),
    db.execute<{ earned: number; used: number }>(sql`
      select coalesce(sum(amount_ore) filter (where kind in ('earn', 'reverse')), 0)::int as earned,
             coalesce(-sum(amount_ore) filter (where kind in ('use', 'refund')), 0)::int as used
      from bonus_transactions where created_at > now() - interval '30 days'`).then((r) => r.rows),
    db.execute<BonusTransaction & { email: string; name: string }>(sql`
      select b.id, b.user_id as "userId", b.amount_ore as "amountOre", b.kind, b.order_id as "orderId", b.note,
             b.created_by as "createdBy", b.created_at as "createdAt", coalesce(u.email, '') as email, coalesce(u.name, '') as name
      from bonus_transactions b left join neon_auth."user" u on u.id::text = b.user_id
      order by b.created_at desc, b.id desc limit 25`).then((r) => r.rows.map((x) => ({ ...x, createdAt: new Date(x.createdAt) }))),
    db.execute<{ userId: string; email: string; name: string; balanceOre: number }>(sql`
      select b.user_id as "userId", coalesce(u.email, '') as email, coalesce(u.name, '') as name, sum(b.amount_ore)::int as "balanceOre"
      from bonus_transactions b left join neon_auth."user" u on u.id::text = b.user_id
      group by b.user_id, u.email, u.name having sum(b.amount_ore) > 0
      order by sum(b.amount_ore) desc limit 10`).then((r) => r.rows),
  ]);
  return {
    outstandingOre: totals?.outstanding ?? 0,
    membersWithBalance: totals?.members ?? 0,
    earned30Ore: last30?.earned ?? 0,
    used30Ore: last30?.used ?? 0,
    recent,
    top,
  };
}

/** For the order page and receipts: what happened to the bonus on an order */
export async function orderBonusRows(orderId: number): Promise<BonusTransaction[]> {
  return getDb().select().from(t).where(eq(t.orderId, orderId)).orderBy(t.createdAt);
}
