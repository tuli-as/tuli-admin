import "server-only";
import { pushToAdminsLater } from "@/lib/push/admin";
import { orderText, stockText } from "@/lib/push/text";
import { LOW_STOCK } from "./admin-products";
import { activeSales, withSale } from "@/plugins/campaigns/api/sales";
import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ShippingMethod } from "@/db/schema";
import { getSite } from "@/lib/tenant/context";
import { getGiftCardByCode, giftCardHeldByOrder, redeemGiftCard, releaseGiftCardForOrder } from "@/plugins/giftCards/api";
export { giftCardAmountFor } from "@/plugins/giftCards/shared";
import type { PickupPoint } from "../shared/pickup-point";
import { recordBonusUse, releaseOrderBonus, reverseOrderBonus } from "@/plugins/club/api/bonus";

// Orders and the server-side cart. The browser cart only holds product ids and quantities
// we trust; names, prices and stock always come from the database.

export interface CartLineInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface PricedLine {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  variantName: string;
  image: string;
  unitPriceOre: number;
  quantity: number;
  /** Units available; null when stock is not tracked */
  maxQuantity: number | null;
  vatRate: number;
}

export interface PricedCart {
  lines: PricedLine[];
  /** Messages about lines that were removed or reduced */
  problems: string[];
  subtotalOre: number;
  shippingOre: number;
  totalOre: number;
}

export const MAX_PER_LINE = 20;

/** Shipping in øre for a cart: free over the business's threshold (if it has one) */
export async function shippingFor(subtotalOre: number): Promise<number> {
  if (subtotalOre === 0) return 0;
  const { freeThreshold, cost } = (await getSite()).shipping;
  return freeThreshold != null && subtotalOre >= freeThreshold * 100 ? 0 : cost * 100;
}

export async function priceCart(rawInput: CartLineInput[]): Promise<PricedCart> {
  const db = getDb();
  // The same product twice counts as one line, so the stock check sees the full quantity
  const merged = new Map<string, CartLineInput>();
  for (const l of rawInput) {
    const key = `${l.productId}:${l.variantId ?? ""}`;
    const prev = merged.get(key);
    merged.set(key, prev ? { ...prev, quantity: prev.quantity + l.quantity } : l);
  }
  const input = [...merged.values()];
  const productIds = [...new Set(input.map((l) => Number(l.productId)).filter(Number.isInteger))];
  const [products, variants] = productIds.length
    ? await Promise.all([
        // Only what the cart needs: the descriptions are most of a product row
        db
          .select({
            id: schema.products.id,
            slug: schema.products.slug,
            name: schema.products.name,
            images: schema.products.images,
            published: schema.products.published,
            stock: schema.products.stock,
            inStock: schema.products.inStock,
            priceOre: schema.products.priceOre,
            vatRate: schema.products.vatRate,
            categorySlug: schema.products.categorySlug,
            brandSlug: schema.products.brandSlug,
          })
          .from(schema.products)
          .where(inArray(schema.products.id, productIds)),
        db.select().from(schema.productVariants).where(inArray(schema.productVariants.productId, productIds)),
      ])
    : [[], []];

  const lines: PricedLine[] = [];
  const problems: string[] = [];
  // Today's sales, as the shop shows them (src/plugins/campaigns/api/sales.ts)
  const sales = productIds.length ? await activeSales() : [];

  for (const item of input) {
    const product = products.find((p) => String(p.id) === item.productId);
    if (!product || !product.published) {
      problems.push("Et produkt i handlekurven finnes ikke lenger og er fjernet.");
      continue;
    }
    const productVariants = variants.filter((v) => v.productId === product.id);
    const variant = item.variantId ? productVariants.find((v) => String(v.id) === item.variantId) : undefined;
    if (productVariants.length > 0 && !variant) {
      problems.push(`Varianten av «${product.name}» finnes ikke lenger. Velg på nytt.`);
      continue;
    }

    const listPriceOre = variant ? variant.priceOre : product.priceOre;
    if (listPriceOre == null) {
      problems.push(`«${product.name} (${variant?.name})» har ingen pris ennå og er fjernet.`);
      continue;
    }
    const unitPriceOre = withSale(listPriceOre, product, sales);

    const stock = variant ? variant.stock : product.stock;
    const inStock = variant ? variant.inStock : product.inStock;
    const fullName = variant ? `${product.name} (${variant.name})` : product.name;
    if (stock != null ? stock <= 0 : !inStock) {
      problems.push(`«${fullName}» er dessverre utsolgt og er fjernet.`);
      continue;
    }

    const wanted = Math.min(Math.max(1, Math.floor(item.quantity) || 1), MAX_PER_LINE);
    const quantity = stock != null ? Math.min(wanted, stock) : wanted;
    if (quantity < wanted) problems.push(`Vi har bare ${stock} igjen av «${fullName}».`);

    lines.push({
      productId: String(product.id),
      variantId: variant ? String(variant.id) : undefined,
      slug: product.slug,
      name: product.name,
      variantName: variant?.name ?? "",
      image: product.images[0] ?? "",
      unitPriceOre,
      quantity,
      maxQuantity: stock,
      vatRate: product.vatRate,
    });
  }

  const subtotalOre = lines.reduce((sum, l) => sum + l.unitPriceOre * l.quantity, 0);
  const shippingOre = await shippingFor(subtotalOre);
  return { lines, problems, subtotalOre, shippingOre, totalOre: subtotalOre + shippingOre };
}

/**
 * What is known about an order before payment, beyond the cart: delivery chosen in the cart
 * (pickup is free), and the customer's details when the business asks for them itself (Vipps
 * without profile sharing).
 */
export type OrderStart = Partial<
  Pick<
    typeof schema.orders.$inferInsert,
    "shippingMethod" | "shippingOre" | "paymentProvider" | "email" | "name" | "phone" | "addressLine1" | "postalCode" | "city"
  >
>;

export async function createPendingOrder(
  cart: PricedCart,
  customer: { id: string; email: string } | null,
  giftCard?: { code: string; amountOre: number },
  pickupPoint?: PickupPoint | null,
  discount?: { code: string; amountOre: number },
  bonus?: { useOre: number; earnOre: number },
  start: OrderStart = {}
) {
  const db = getDb();
  const giftCardOre = giftCard?.amountOre ?? 0;
  // Bonus used is a discount on the goods too: kept in discountOre (MVA, Stripe), and apart in bonusOre
  const bonusOre = bonus?.useOre ?? 0;
  const discountOre = (discount?.amountOre ?? 0) + bonusOre;
  const [order] = await db
    .insert(schema.orders)
    .values({
      ...start,
      customerId: customer?.id ?? null,
      email: start.email ?? customer?.email ?? "",
      subtotalOre: cart.subtotalOre,
      shippingOre: start.shippingOre ?? cart.shippingOre,
      giftCardCode: giftCard?.code ?? "",
      giftCardOre,
      discountOre,
      discountCode: discount?.code ?? "",
      bonusOre,
      bonusEarnOre: bonus?.earnOre ?? 0,
      totalOre: cart.subtotalOre + (start.shippingOre ?? cart.shippingOre) - discountOre - giftCardOre,
      pickupPoint: pickupPoint ?? null,
    })
    .returning();
  await db.insert(schema.orderItems).values(
    cart.lines.map((l) => ({
      orderId: order.id,
      productId: Number(l.productId),
      variantId: l.variantId ? Number(l.variantId) : null,
      name: l.name,
      variantName: l.variantName,
      image: l.image,
      unitPriceOre: l.unitPriceOre,
      quantity: l.quantity,
      vatRate: l.vatRate,
    }))
  );
  return order;
}

export interface PaymentDetails {
  email?: string;
  name?: string;
  phone?: string;
  addressLine1?: string;
  addressLine2?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  paymentIntentId?: string;
  shippingMethod?: ShippingMethod;
  /** What the customer actually paid (pickup makes shipping free) */
  shippingOre?: number;
  discountOre?: number;
  discountCode?: string;
  totalOre?: number;
}

/**
 * Marks a pending order as paid and takes the items out of stock. Safe to call more than
 * once (webhook and confirmation page may both do it): only the first call changes anything.
 */
export async function markOrderPaid(orderId: number, details: PaymentDetails): Promise<boolean> {
  const db = getDb();
  const clean = (v: string | undefined) => v?.trim() || undefined;
  const now = new Date();
  const updated = await db
    .update(schema.orders)
    .set({
      status: "paid",
      paidAt: now,
      updatedAt: now,
      email: clean(details.email),
      name: clean(details.name),
      phone: clean(details.phone),
      addressLine1: clean(details.addressLine1),
      addressLine2: clean(details.addressLine2),
      postalCode: clean(details.postalCode),
      city: clean(details.city),
      country: clean(details.country),
      stripePaymentIntentId: clean(details.paymentIntentId),
      shippingMethod: details.shippingMethod,
      shippingOre: details.shippingOre,
      discountOre: details.discountOre,
      discountCode: clean(details.discountCode),
      totalOre:
        details.shippingOre != null || details.discountOre != null
          ? sql`${schema.orders.subtotalOre} + ${details.shippingOre ?? schema.orders.shippingOre} - ${details.discountOre ?? 0} - ${schema.orders.giftCardOre}`
          : undefined,
    })
    // An expired checkout can still be paid in rare cases, so cancelled unpaid orders count too
    .where(and(eq(schema.orders.id, orderId), sql`${schema.orders.paidAt} is null`))
    .returning({
      id: schema.orders.id,
      totalOre: schema.orders.totalOre,
      giftCardCode: schema.orders.giftCardCode,
      giftCardOre: schema.orders.giftCardOre,
      customerId: schema.orders.customerId,
      bonusOre: schema.orders.bonusOre,
    });
  if (updated.length === 0) return false;
  await recordBonusUse(updated[0]);
  // To the phones with the Tuli app (docs/mobilapp.md): the number and the amount, never the customer
  await pushToAdminsLater("ordre", orderText(updated[0].id, updated[0].totalOre));

  // The gift card amount was taken when the order was made. What is missing (the checkout ran out and gave it
  // back before it was paid after all, or the order is older than that) is taken now.
  const { giftCardCode, giftCardOre } = updated[0];
  if (giftCardCode && giftCardOre > 0) {
    const missing = giftCardOre - (await giftCardHeldByOrder(orderId));
    const card = missing > 0 ? await getGiftCardByCode(giftCardCode) : null;
    const taken = card ? await redeemGiftCard(card.id, missing, { place: "nettbutikk", orderId }) : 0;
    if (taken < missing) {
      console.error("[orders] gift card balance was lower than used on the order", { orderId, giftCardCode, giftCardOre, missing, taken });
    }
  }

  if (details.totalOre != null && details.totalOre !== updated[0].totalOre) {
    console.error("[orders] paid amount differs from order total", { orderId, paid: details.totalOre, total: updated[0].totalOre });
  }
  await adjustStock(orderId, -1);
  return true;
}

/** Takes items out of stock (direction -1) or puts them back (+1). Untracked stock is left alone. */
async function adjustStock(orderId: number, direction: 1 | -1) {
  const items = await getDb().select().from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId));
  for (const item of items) await changeStock(item.productId, item.variantId, direction * item.quantity);
}

/** Changes the stock of a product or variant by `change` (also used by the cash register). Untracked stock is left alone. */
export async function changeStock(productId: number | null, variantId: number | null, change: number) {
  const before = change < 0 ? await stockOf(productId, variantId) : null;
  await applyStock(productId, variantId, change);
  if (before) await pushStock(before, productId, variantId);
}

/** The tracked stock and the name before a sale, for the push when it runs low (null: untracked) */
async function stockOf(productId: number | null, variantId: number | null) {
  const db = getDb();
  const p = schema.products;
  const v = schema.productVariants;
  if (variantId) {
    const [row] = await db.select({ id: p.id, name: p.name, variant: v.name, stock: v.stock }).from(v).innerJoin(p, eq(p.id, v.productId)).where(eq(v.id, variantId));
    return row?.stock != null ? { productId: row.id, name: row.variant ? `${row.name}, ${row.variant}` : row.name, stock: row.stock } : null;
  }
  if (!productId) return null;
  const [row] = await db.select({ id: p.id, name: p.name, stock: p.stock }).from(p).where(eq(p.id, productId));
  return row?.stock != null ? { productId: row.id, name: row.name, stock: row.stock } : null;
}

/** «Lite igjen» when the stock goes down to LOW_STOCK, «Utsolgt» at 0: once, as it crosses */
async function pushStock(before: { productId: number; name: string; stock: number }, productId: number | null, variantId: number | null) {
  const after = await stockOf(productId, variantId);
  if (!after) return;
  const crossed = (after.stock <= 0 && before.stock > 0) || (after.stock > 0 && after.stock <= LOW_STOCK && before.stock > LOW_STOCK);
  if (crossed) await pushToAdminsLater("lager", stockText(before.productId, before.name, after.stock));
}

async function applyStock(productId: number | null, variantId: number | null, change: number) {
  const db = getDb();
  if (variantId) {
    await db
      .update(schema.productVariants)
      .set({
        stock: sql`greatest(${schema.productVariants.stock} + ${change}, 0)`,
        inStock: sql`${schema.productVariants.stock} + ${change} > 0`,
      })
      .where(and(eq(schema.productVariants.id, variantId), isNotNull(schema.productVariants.stock)));
    if (productId) {
      // A product with variants is in stock while any variant is
      await db
        .update(schema.products)
        .set({
          inStock: sql`exists (select 1 from ${schema.productVariants} where ${schema.productVariants.productId} = ${productId} and ${schema.productVariants.inStock})`,
        })
        .where(eq(schema.products.id, productId));
    }
  } else if (productId) {
    await db
      .update(schema.products)
      .set({
        stock: sql`greatest(${schema.products.stock} + ${change}, 0)`,
        inStock: sql`${schema.products.stock} + ${change} > 0`,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.products.id, productId), isNotNull(schema.products.stock)));
  }
}

/** Unpaid checkout that was abandoned or expired: what it held on the gift card and the bonus is given back */
export async function cancelPendingOrder(orderId: number) {
  const ended = await getDb()
    .update(schema.orders)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(schema.orders.id, orderId), eq(schema.orders.status, "pending")))
    .returning({ id: schema.orders.id, giftCardCode: schema.orders.giftCardCode });
  // Only the call that ended it gives back, so it happens once
  if (ended.length) await releaseUnpaid(ended[0]);
}

async function releaseUnpaid(order: { id: number; giftCardCode: string }) {
  const card = order.giftCardCode ? await getGiftCardByCode(order.giftCardCode) : null;
  if (card) await releaseGiftCardForOrder(card.id, order.id, `Ordre ${order.id} ble ikke betalt`);
  await releaseOrderBonus(order.id);
}

export type Order = typeof schema.orders.$inferSelect;
export type OrderItem = typeof schema.orderItems.$inferSelect;
export type OrderWithItems = Order & { items: OrderItem[] };

async function withItems(orders: Order[]): Promise<OrderWithItems[]> {
  if (orders.length === 0) return [];
  const items = await getDb()
    .select()
    .from(schema.orderItems)
    .where(inArray(schema.orderItems.orderId, orders.map((o) => o.id)))
    .orderBy(schema.orderItems.id);
  return orders.map((o) => ({ ...o, items: items.filter((i) => i.orderId === o.id) }));
}

export async function getOrder(id: number): Promise<OrderWithItems | null> {
  const [order] = await getDb().select().from(schema.orders).where(eq(schema.orders.id, id));
  return order ? (await withItems([order]))[0] : null;
}

export async function getOrderByPublicId(publicId: string): Promise<OrderWithItems | null> {
  if (!/^[0-9a-f-]{36}$/i.test(publicId)) return null;
  const [order] = await getDb().select().from(schema.orders).where(eq(schema.orders.publicId, publicId));
  return order ? (await withItems([order]))[0] : null;
}

export async function listOrders(): Promise<OrderWithItems[]> {
  const orders = await getDb().select().from(schema.orders).orderBy(desc(schema.orders.createdAt)).limit(500);
  return withItems(orders);
}

/**
 * Orders the customer has paid for, and those placed without logging in with the same e-mail when the
 * e-mail is confirmed: an account can be made with someone else's address (sikkerhetsgjennomgangen 2026-12-16)
 */
export async function listCustomerOrders(customer: { id: string; email: string; emailVerified: boolean }): Promise<OrderWithItems[]> {
  const mine = eq(schema.orders.customerId, customer.id);
  const orders = await getDb()
    .select()
    .from(schema.orders)
    .where(
      and(
        isNotNull(schema.orders.paidAt),
        customer.emailVerified ? or(mine, sql`lower(${schema.orders.email}) = ${customer.email.toLowerCase()}`) : mine
      )
    )
    .orderBy(desc(schema.orders.createdAt));
  return withItems(orders);
}

export async function updateOrder(
  id: number,
  values: Partial<Pick<Order, "status" | "trackingNumber" | "note" | "shippedAt" | "shipmentId" | "labelUrl" | "trackingUrl">>
) {
  await getDb()
    .update(schema.orders)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(schema.orders.id, id));
}

/** Cancel a paid order: items back in stock, gift card amount back on the card, bonus undone (the card payment is refunded in Stripe) */
export async function cancelPaidOrder(id: number): Promise<boolean> {
  const now = new Date();
  const updated = await getDb()
    .update(schema.orders)
    .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
    .where(and(eq(schema.orders.id, id), inArray(schema.orders.status, ["paid", "shipped"])))
    .returning({ id: schema.orders.id });
  if (updated.length === 0) return false;
  await adjustStock(id, 1);
  const order = await getOrder(id);
  // What the order holds on the card: also right when the balance did not cover all of it
  const card = order?.giftCardCode ? await getGiftCardByCode(order.giftCardCode) : null;
  if (card) await releaseGiftCardForOrder(card.id, id, `Ordre ${id} kansellert`);
  await reverseOrderBonus(id);
  return true;
}

export async function deleteUnpaidOrder(id: number): Promise<boolean> {
  // Ended first, so what it held is given back once (the log keeps the order id until it is deleted)
  await cancelPendingOrder(id);
  const deleted = await getDb()
    .delete(schema.orders)
    .where(and(eq(schema.orders.id, id), sql`${schema.orders.paidAt} is null`))
    .returning({ id: schema.orders.id });
  return deleted.length > 0;
}

// Labels

export type OrderTone = "waiting" | "todo" | "done" | "cancelled";

export function orderStatus(
  order: Pick<Order, "status" | "paidAt" | "shippingMethod">,
  audience: "admin" | "customer" = "admin"
): { label: string; tone: OrderTone } {
  const pickup = order.shippingMethod === "pickup";
  switch (order.status) {
    case "pending":
      return { label: "Venter på betaling", tone: "waiting" };
    case "paid":
      if (audience === "customer") return { label: pickup ? "Klargjøres for henting" : "Pakkes", tone: "todo" };
      return { label: pickup ? "Skal hentes" : "Til sending", tone: "todo" };
    case "shipped":
      return { label: pickup ? "Klar til henting" : "Sendt", tone: "done" };
    case "cancelled":
      return order.paidAt ? { label: "Kansellert", tone: "cancelled" } : { label: "Ikke fullført", tone: "waiting" };
  }
}
