import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import { giftCardText } from "@/lib/push/text";
import { randomInt } from "node:crypto";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getTenant } from "@/lib/tenant/context";

export type GiftCard = typeof schema.giftCards.$inferSelect;
export type GiftCardUse = typeof schema.giftCardUses.$inferSelect;
export type GiftCardWithUses = GiftCard & { uses: GiftCardUse[] };

// No 0/O, 1/I/L: easy to read out loud and type in
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const block = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** The business's prefix on gift card codes ("LINDE"): its setting, else its id in capitals */
export async function codePrefix(): Promise<string> {
  const tenant = await getTenant();
  return (tenant.settings.giftCards?.codePrefix || tenant.id).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

/** What a code looks like at this business, for the fields where it is typed in («LINDE-XXXX-XXXX») */
export const codePlaceholder = async () => `${await codePrefix()}-XXXX-XXXX`;

export async function generateCode(): Promise<string> {
  return `${await codePrefix()}-${block()}-${block()}`;
}

/** "linde 7kq4m2xp", "7KQ4-M2XP" etc. → "LINDE-7KQ4-M2XP" */
export async function normalizeCode(input: string): Promise<string> {
  const prefix = await codePrefix();
  const chars = input.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(new RegExp(`^${prefix}`), "");
  return chars.length === 8 ? `${prefix}-${chars.slice(0, 4)}-${chars.slice(4)}` : input.trim().toUpperCase();
}

/** Expiry: the business's validity in years from the given day */
const validUntil = async (from: Date) => {
  const years = (await getTenant()).settings.giftCards?.validYears ?? 1;
  const d = new Date(from);
  d.setFullYear(d.getFullYear() + years);
  return d;
};

export async function createGiftCard(values: {
  amountOre: number;
  buyerName?: string;
  buyerEmail?: string;
  recipientName?: string;
  message?: string;
  source: "nett" | "klinikk" | "shopify";
  /** Created in the clinic: already paid */
  paid?: boolean;
  note?: string;
}): Promise<GiftCard> {
  const now = new Date();
  for (let attempt = 0; ; attempt++) {
    try {
      const [card] = await getDb()
        .insert(schema.giftCards)
        .values({
          code: await generateCode(),
          amountOre: values.amountOre,
          balanceOre: values.amountOre,
          buyerName: values.buyerName ?? "",
          buyerEmail: values.buyerEmail ?? "",
          recipientName: values.recipientName ?? "",
          message: values.message ?? "",
          source: values.source,
          note: values.note ?? "",
          status: values.paid ? "active" : "pending",
          paidAt: values.paid ? now : null,
          expiresAt: values.paid ? await validUntil(now) : null,
        })
        .returning();
      return card;
    } catch (error) {
      // A code collision is astronomically unlikely, but try a new code rather than fail
      if (attempt >= 3) throw error;
    }
  }
}

/** Marks a gift card paid; true only the first time (so the e-mails go out once) */
export async function markGiftCardPaid(
  id: number,
  details: { buyerEmail?: string; buyerName?: string; paymentIntentId?: string }
): Promise<boolean> {
  const now = new Date();
  const updated = await getDb()
    .update(schema.giftCards)
    .set({
      status: "active",
      paidAt: now,
      expiresAt: await validUntil(now),
      buyerEmail: details.buyerEmail || undefined,
      buyerName: details.buyerName || undefined,
      stripePaymentIntentId: details.paymentIntentId || undefined,
    })
    .where(and(eq(schema.giftCards.id, id), isNull(schema.giftCards.paidAt)))
    .returning({ id: schema.giftCards.id, amountOre: schema.giftCards.amountOre });
  // To the phones with the Tuli app (docs/mobilapp.md): the amount, never the buyer
  if (updated.length) await pushToAdminsLater("gavekort", giftCardText(updated[0].id, updated[0].amountOre));
  return updated.length > 0;
}

/**
 * The bonus card for a gift card bought during a gift card campaign, to the buyer. Safe to
 * call more than once (the webhook and the return from Stripe can both get here): there is
 * at most one bonus card per gift card.
 */
export async function ensureBonusGiftCard(parentId: number, amountOre: number): Promise<GiftCard | null> {
  if (amountOre <= 0) return null;
  const existing = await getBonusCardFor(parentId);
  if (existing) return existing;
  const parent = await getGiftCardById(parentId);
  if (!parent?.paidAt) return null;
  const now = new Date();
  const [card] = await getDb()
    .insert(schema.giftCards)
    .values({
      code: await generateCode(),
      amountOre,
      balanceOre: amountOre,
      buyerName: parent.buyerName,
      buyerEmail: parent.buyerEmail,
      message: "Bonus fra gavekortkampanjen",
      source: "bonus",
      bonusForId: parent.id,
      note: `Bonus for gavekort ${parent.code}`,
      status: "active",
      paidAt: now,
      expiresAt: await validUntil(now),
    })
    .onConflictDoNothing({ target: schema.giftCards.bonusForId })
    .returning();
  return card ?? getBonusCardFor(parentId);
}

export async function getBonusCardFor(parentId: number): Promise<GiftCard | null> {
  const [card] = await getDb().select().from(schema.giftCards).where(eq(schema.giftCards.bonusForId, parentId));
  return card ?? null;
}

export async function cancelPendingGiftCard(id: number) {
  await getDb()
    .update(schema.giftCards)
    .set({ status: "cancelled" })
    .where(and(eq(schema.giftCards.id, id), eq(schema.giftCards.status, "pending")));
}

export function isUsable(card: GiftCard, now = new Date()): boolean {
  return card.status === "active" && card.balanceOre > 0 && (!card.expiresAt || card.expiresAt > now);
}

/** Why a code cannot be used, in words for the customer; null when it can */
export function unusableReason(card: GiftCard | null): string | null {
  if (!card || card.status === "pending") return "Fant ikke gavekortet. Sjekk koden og prøv igjen.";
  if (card.status === "cancelled") return "Dette gavekortet er ikke gyldig.";
  if (card.expiresAt && card.expiresAt <= new Date()) return "Dette gavekortet har gått ut på dato.";
  if (card.balanceOre <= 0) return "Dette gavekortet er brukt opp.";
  return null;
}

export async function getGiftCardByCode(code: string): Promise<GiftCard | null> {
  const [card] = await getDb().select().from(schema.giftCards).where(eq(schema.giftCards.code, await normalizeCode(code)));
  return card ?? null;
}

export async function getGiftCardById(id: number): Promise<GiftCard | null> {
  const [card] = await getDb().select().from(schema.giftCards).where(eq(schema.giftCards.id, id));
  return card ?? null;
}

export async function getGiftCardByPublicId(publicId: string): Promise<GiftCard | null> {
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return null;
  const [card] = await getDb().select().from(schema.giftCards).where(eq(schema.giftCards.publicId, publicId));
  return card ?? null;
}

export async function getGiftCard(id: number): Promise<GiftCardWithUses | null> {
  const db = getDb();
  const [card] = await db.select().from(schema.giftCards).where(eq(schema.giftCards.id, id));
  if (!card) return null;
  const uses = await db
    .select()
    .from(schema.giftCardUses)
    .where(eq(schema.giftCardUses.giftCardId, id))
    .orderBy(desc(schema.giftCardUses.createdAt));
  return { ...card, uses };
}

export async function listGiftCards(): Promise<GiftCard[]> {
  return getDb().select().from(schema.giftCards).orderBy(desc(schema.giftCards.createdAt)).limit(1000);
}

/**
 * Takes an amount off the balance and logs it. The balance never goes below zero; returns
 * the amount actually taken (0 if the card was already used up).
 */
export async function redeemGiftCard(
  id: number,
  amountOre: number,
  use: { place: "nettbutikk" | "klinikk"; orderId?: number; bookingId?: number; note?: string; createdBy?: string }
): Promise<number> {
  const db = getDb();
  const [before] = await db.select({ balance: schema.giftCards.balanceOre }).from(schema.giftCards).where(eq(schema.giftCards.id, id));
  if (!before) return 0;
  const taken = Math.min(amountOre, before.balance);
  if (taken <= 0) return 0;
  const updated = await db
    .update(schema.giftCards)
    .set({ balanceOre: sql`${schema.giftCards.balanceOre} - ${taken}` })
    // Only if nobody else used it in the meantime
    .where(and(eq(schema.giftCards.id, id), gte(schema.giftCards.balanceOre, taken)))
    .returning({ id: schema.giftCards.id });
  if (updated.length === 0) return redeemGiftCard(id, amountOre, use);
  await db.insert(schema.giftCardUses).values({
    giftCardId: id,
    amountOre: taken,
    place: use.place,
    orderId: use.orderId ?? null,
    bookingId: use.bookingId ?? null,
    note: use.note ?? "",
    createdBy: use.createdBy ?? "",
  });
  return taken;
}

/** Puts an amount back on a gift card, e.g. when a shop order is cancelled */
export async function restoreGiftCard(id: number, amountOre: number, note: string, createdBy = "") {
  const db = getDb();
  await db
    .update(schema.giftCards)
    .set({ balanceOre: sql`${schema.giftCards.balanceOre} + ${amountOre}` })
    .where(eq(schema.giftCards.id, id));
  await db.insert(schema.giftCardUses).values({ giftCardId: id, amountOre: -amountOre, place: "nettbutikk", note, createdBy });
}

// A shop order takes its gift card amount when it is made, not when it is paid, so the same balance cannot pay
// for two orders opened at the same time (sikkerhetsgjennomgangen 2026-12-16). The uses logged with the order
// say what it holds: taken minus given back.

/** What an order holds on its gift card now */
export async function giftCardHeldByOrder(orderId: number): Promise<number> {
  const [row] = await getDb()
    .select({ sum: sql<number>`coalesce(sum(${schema.giftCardUses.amountOre}), 0)::int` })
    .from(schema.giftCardUses)
    .where(eq(schema.giftCardUses.orderId, orderId));
  return row?.sum ?? 0;
}

/** Takes the whole amount for an order, or nothing: false when the balance is no longer there */
export async function holdGiftCardForOrder(id: number, orderId: number, amountOre: number): Promise<boolean> {
  if (amountOre <= 0) return true;
  const taken = await redeemGiftCard(id, amountOre, { place: "nettbutikk", orderId });
  if (taken >= amountOre) return true;
  if (taken > 0) await giveBackForOrder(id, orderId, taken, `Ordre ${orderId}: ikke nok saldo`);
  return false;
}

/** Gives back what an order holds on the card (an unpaid order that ended, or a paid order cancelled) */
export async function releaseGiftCardForOrder(id: number, orderId: number, note: string): Promise<number> {
  const held = await giftCardHeldByOrder(orderId);
  if (held > 0) await giveBackForOrder(id, orderId, held, note);
  return Math.max(held, 0);
}

async function giveBackForOrder(id: number, orderId: number, amountOre: number, note: string) {
  const db = getDb();
  await db
    .update(schema.giftCards)
    .set({ balanceOre: sql`${schema.giftCards.balanceOre} + ${amountOre}` })
    .where(eq(schema.giftCards.id, id));
  await db.insert(schema.giftCardUses).values({ giftCardId: id, amountOre: -amountOre, place: "nettbutikk", orderId, note });
}
