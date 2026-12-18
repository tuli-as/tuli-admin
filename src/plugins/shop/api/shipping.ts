import "server-only";
import type { Order } from "./orders";
import type { PickupPoint } from "../shared/pickup-point";
import { tenantCache } from "@/lib/tenant/cache";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { parseAddress } from "@/lib/tenant/types";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { parcelOf, type Parcel } from "../shared/parcel";

// Shipping labels through Profrakt (Bring, PostNord, Helthjem …): https://api.profrakt.no
// REST API at https://edi.no with the headers X-Profrakt-Key and X-Profrakt-Sender.
//
// Keys and settings per business, in the register:
//   PROFRAKT_API_KEY        API key from Profrakt
//   PROFRAKT_SENDER_ID      "managership" id = the address parcels are sent from (Admin → Frakt shows it);
//                           optional when the account has only one address
//   PROFRAKT_AGREEMENT_ID   carrier agreement id  } which shipping product to use;
//   PROFRAKT_PRODUCT        product identifier    } Admin → Frakt lists them
//   PROFRAKT_STAGE=true     use Profrakt's test environment
//   PROFRAKT_DEFAULT_WEIGHT_GRAMS, PROFRAKT_PARCEL_CM ("25x20x10")   optional defaults
//
// Profrakt does not charge for a shipment until the carrier has received the parcel.

// Posten/Bring allow 35 characters for a name; Profrakt refuses the shipment if it is longer
const NAME_MAX = 35;

/** The business's name on the label, with the company name when it fits ("Fjellbu Honning" is already in "Kari Nordmann (Fjellbu Honning)") */
export function senderName(name: string, companyName?: string): string {
  const full = !companyName ? name : companyName.includes(name) ? companyName : `${name} (${companyName})`;
  return full.length <= NAME_MAX ? full : name.slice(0, NAME_MAX);
}

/** Where returns go: the business's own name and address ("Street 2, 1482 Town") */
async function returnAddress() {
  const { name, settings } = await getTenant();
  const { street, postcode, city } = parseAddress(settings.address);
  return {
    name: senderName(name, settings.companyName),
    address1: street,
    postcode,
    city,
    country: "NO",
    email: settings.email,
    mobile: settings.phone.replace(/\s/g, ""),
  };
}

/** API key set: enough to list sender addresses and agreements */
export async function hasProfraktKey(): Promise<boolean> {
  return Boolean(await tenantSecret("PROFRAKT_API_KEY"));
}

export async function shippingProduct(): Promise<{ agreement: number; product: string } | null> {
  const [agreementId, product] = await Promise.all([tenantSecret("PROFRAKT_AGREEMENT_ID"), tenantSecret("PROFRAKT_PRODUCT")]);
  const agreement = Number(agreementId);
  return agreement && product ? { agreement, product } : null;
}

export async function defaultParcelWeight(): Promise<number> {
  return Number(await tenantSecret("PROFRAKT_DEFAULT_WEIGHT_GRAMS")) || 500;
}

async function parcelSize(): Promise<{ length: number; width: number; height: number }> {
  const [length, width, height] = ((await tenantSecret("PROFRAKT_PARCEL_CM")) ?? "25x20x10").split("x").map(Number);
  return { length: length || 25, width: width || 20, height: height || 10 };
}

/** The parcel an order makes: the weight from the products, and the size for a single product (src/plugins/shop/shared/parcel.ts) */
export async function orderParcel(orderId: number): Promise<Parcel> {
  const db = getDb();
  const i = schema.orderItems;
  const p = schema.products;
  const v = schema.productVariants;
  const rows = await db
    .select({ quantity: i.quantity, productWeight: p.weightGrams, variantWeight: v.weightGrams, length: p.lengthCm, width: p.widthCm, height: p.heightCm })
    .from(i)
    .leftJoin(p, eq(p.id, i.productId))
    .leftJoin(v, eq(v.id, i.variantId))
    .where(eq(i.orderId, orderId))
    .catch(() => []);
  return parcelOf(
    rows.map((r) => ({ quantity: r.quantity, productWeight: r.productWeight, variantWeight: r.variantWeight, size: { length: r.length, width: r.width, height: r.height } })),
    await defaultParcelWeight()
  );
}

/** Profrakt's test environment when the business has PROFRAKT_STAGE=true */
export async function isProfraktStage(): Promise<boolean> {
  return (await tenantSecret("PROFRAKT_STAGE")) === "true";
}

const baseUrl = async () => ((await isProfraktStage()) ? "https://edistage.adminpanel.no" : "https://edi.no");

export class ShippingError extends Error {}

async function call<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string>; sender?: number | null } = {}
): Promise<T> {
  const apiKey = await tenantSecret("PROFRAKT_API_KEY");
  if (!apiKey) throw new ShippingError("Profrakt er ikke koblet til.");
  const url = `${await baseUrl()}${path}${init.query ? `?${new URLSearchParams(init.query)}` : ""}`;
  const response = await fetch(url, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Profrakt-Key": apiKey,
      // Agreements and shipments belong to a sender address
      ...(init.sender ? { "X-Profrakt-Sender": String(init.sender) } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON; handled below
  }
  if (!response.ok) {
    console.error("[profrakt] request failed", { path, status: response.status, body: text.slice(0, 500) });
    const body = (data ?? {}) as { message?: string; error?: string; errors?: unknown };
    const detail = body.message ?? body.error ?? (body.errors ? JSON.stringify(body.errors).slice(0, 200) : null);
    throw new ShippingError(detail ? String(detail) : `HTTP ${response.status}`);
  }
  return data as T;
}

// Profile and agreements (Admin → Frakt, and the product rules)

export interface Managership {
  id: number;
  name: string;
  alias?: string;
  address1?: string;
  postalCode?: string;
  city?: string;
}

/** The sender addresses ("managerships") the API key can send from */
export async function getManagerships(): Promise<Managership[]> {
  const data = await call<{ managerships?: Managership[] }>("/profile");
  return data.managerships ?? [];
}

export interface AgreementProduct {
  identifier: string;
  name: string;
  isB2B?: boolean;
  rules?: { identifier: string; value: string }[];
  services?: { identifier: string; name: string }[];
}

export interface Agreement {
  id: number;
  description?: string;
  carrier: { identifier: string; name: string; logoSquare?: string };
  products: AgreementProduct[];
}

/** The sender address to use: PROFRAKT_SENDER_ID, or the account's only address */
export async function pickSender(managerships: Managership[]): Promise<number | null> {
  const configured = Number(await tenantSecret("PROFRAKT_SENDER_ID"));
  if (configured) return configured;
  return managerships.length === 1 ? managerships[0].id : null;
}

// Sender and agreements rarely change: cached so the cart's pickup point search stays quick
const cachedManagerships = tenantCache(() => getManagerships(), ["profrakt-managerships"], { revalidate: 3600 });
const cachedAgreements = tenantCache((sender: number) => getAgreements(sender), ["profrakt-agreements"], { revalidate: 3600 });

async function resolveSender(): Promise<number> {
  const sender = Number(await tenantSecret("PROFRAKT_SENDER_ID")) || (await pickSender(await cachedManagerships()));
  if (!sender) throw new ShippingError("Profrakt-kontoen har flere avsenderadresser. Velg én i Fraktoppsett (PROFRAKT_SENDER_ID).");
  return sender;
}

export async function getAgreements(sender: number): Promise<Agreement[]> {
  const data = await call<{ agreements?: Agreement[] }>("/agreements", { sender });
  return data.agreements ?? [];
}

export const productRule = (product: AgreementProduct | undefined, id: string) =>
  product?.rules?.find((r) => r.identifier === id)?.value === "true";

/** The shipping products to choose from when the label is made (shipping.labelProducts), the first chosen to begin with */
export async function labelProducts(): Promise<{ agreement: number; product: string; label: string; hint?: string }[]> {
  const listed = (await getTenant()).settings.shipping.labelProducts;
  if (listed?.length) return listed;
  const one = await shippingProduct();
  return one ? [{ ...one, label: "" }] : [];
}

/** The shipping product for the label (one of labelProducts, or the configured one) with its carrier and sender */
async function chosenProduct(wanted?: { agreement: number; product: string }) {
  const listed = await labelProducts();
  const choice = (wanted && listed.find((p) => p.agreement === wanted.agreement && p.product === wanted.product)) || listed[0] || (await shippingProduct());
  if (!choice) throw new ShippingError("Fraktprodukt er ikke valgt (PROFRAKT_AGREEMENT_ID og PROFRAKT_PRODUCT).");
  const sender = await resolveSender();
  const agreement = (await cachedAgreements(sender)).find((a) => a.id === choice.agreement);
  const product = agreement?.products.find((p) => p.identifier === choice.product);
  if (!agreement || !product) throw new ShippingError(`Fant ikke produktet «${choice.product}» på avtale ${choice.agreement}.`);
  return { choice, sender, carrier: agreement.carrier.identifier, product };
}

// Pickup points

type PartnerQuery = { postcode: string; address?: string; city?: string; country?: string };

async function searchPartners(sender: number, carrier: string, product: string, where: PartnerQuery): Promise<PickupPoint[]> {
  const query: Record<string, string> = { country: where.country || "NO", carrier, product, postcode: where.postcode };
  if (where.address) query.address = where.address;
  if (where.city) query.city = where.city;
  const data = await call<{
    results?: {
      partners?: {
        customerNumber?: string;
        number: string;
        name: string;
        address1: string;
        postcode: string;
        city: string;
        country: string;
        distanceInKm?: number;
      }[];
    };
  }>("/partners", { query, sender });
  return (data.results?.partners ?? []).map((p) => ({
    number: String(p.number),
    customerNumber: p.customerNumber ?? "",
    name: p.name,
    address1: p.address1,
    postcode: p.postcode,
    city: p.city,
    country: p.country || "NO",
    distanceKm: p.distanceInKm,
  }));
}

const cachedPartners = tenantCache(searchPartners, ["profrakt-partners"], { revalidate: 86400 });

/**
 * Pickup points near a postcode, for the cart. null when the shipping product does not
 * deliver to a pickup point the customer can choose (the carrier then picks one).
 */
export async function findPickupPoints(postcode: string): Promise<PickupPoint[] | null> {
  const { sender, carrier, product } = await chosenProduct();
  if (!productRule(product, "service_partner_possible") && !productRule(product, "requires_service_partner")) return null;
  const points = await cachedPartners(sender, carrier, product.identifier, { postcode });
  // The carrier's own order is not by distance; nearest first is what customers expect
  return points.toSorted((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)).slice(0, 8);
}

// Shipments

interface ServicePartner {
  customer_number: string;
  number: string;
  name: string;
  address1: string;
  postcode: string;
  city: string;
  country: string;
}

const toServicePartner = (p: PickupPoint): ServicePartner => ({
  customer_number: p.customerNumber,
  number: p.number,
  name: p.name,
  address1: p.address1,
  postcode: p.postcode,
  city: p.city,
  country: p.country,
});

/** What the business sends with: return address, parcel size and how it is described */
export interface ShipmentSender {
  returnAddress: Awaited<ReturnType<typeof returnAddress>>;
  parcel: { length: number; width: number; height: number };
  description: string;
  provider: string;
}

/** The sender, with the parcel's own size when it is known (one product with a size) */
async function senderWithSize(size?: { length: number; width: number; height: number } | null): Promise<ShipmentSender> {
  const from = await shipmentSender();
  return size ? { ...from, parcel: size } : from;
}

async function shipmentSender(): Promise<ShipmentSender> {
  const [address, parcel, description, tenant] = await Promise.all([
    returnAddress(),
    parcelSize(),
    tenantSecret("PROFRAKT_PARCEL_DESCRIPTION"),
    getTenant(),
  ]);
  return { returnAddress: address, parcel, description: description || "Varer", provider: `${tenant.name} nettbutikk` };
}

/** The request body for a shipment; separate so it can be checked without calling Profrakt */
export function consignmentRequest(
  order: Order,
  weightGrams: number,
  choice: { agreement: number; product: string },
  from: ShipmentSender,
  servicePartner?: ServicePartner | null,
  services: string[] = [],
  /** Test label: no e-mail or SMS from the carrier to the customer */
  test = false
) {
  return {
    consignments: [
      {
        transportAgreement: choice.agreement,
        product: choice.product,
        ...(services.length > 0 ? { services: services.map((id) => ({ id })) } : {}),
        parts: {
          consignee: {
            name: order.name.slice(0, NAME_MAX),
            address1: order.addressLine1,
            address2: order.addressLine2 || null,
            postcode: order.postalCode,
            city: order.city,
            country: order.country || "NO",
            email: test ? "test@example.com" : order.email,
            mobile: test ? null : order.phone || null,
          },
          returnAddress: from.returnAddress,
          ...(servicePartner ? { servicePartner } : {}),
        },
        items: [
          {
            itemType: "package",
            amount: 1,
            // Profrakt uses kilos and centimetres
            weight: Math.max(0.01, Math.round(weightGrams) / 1000),
            ...from.parcel,
            description: from.description,
          },
        ],
        values: [
          { name: "correlation-id", value: String(order.id) },
          { name: "provider", value: from.provider },
        ],
        references: { consignor: `Ordre ${order.id}`, consignee: null },
      },
    ],
  };
}

export interface CreatedShipment {
  id: string;
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
}

export async function createShipment(
  order: Order,
  weightGrams: number,
  options: { test?: boolean; product?: { agreement: number; product: string }; size?: { length: number; width: number; height: number } | null } = {}
): Promise<CreatedShipment> {
  const { choice, sender, carrier, product } = await chosenProduct(options.product);

  // The pickup point the customer chose. Bring only honours it with its "choice of pickup
  // point" service; without a choice Bring uses the nearest. Products that must have a
  // pickup point (PostNord Service Point) get the nearest to the customer's address. Not when the
  // business has switched the choice off (Bring charges for it, 2026-11-27), and not for a
  // product without pickup points (in the mailbox)
  const honoured = (await getTenant()).settings.shipping.pickupChoice !== false && (product.services ?? []).some((s) => s.identifier.endsWith("choice_of_pickup_point"));
  let partner: ServicePartner | null = order.pickupPoint && honoured ? toServicePartner(order.pickupPoint) : null;
  const services = partner
    ? (product.services ?? []).filter((s) => s.identifier.endsWith("choice_of_pickup_point")).map((s) => s.identifier)
    : [];
  if (!partner && productRule(product, "requires_service_partner")) {
    const [nearest] = await searchPartners(sender, carrier, choice.product, {
      postcode: order.postalCode,
      address: order.addressLine1,
      city: order.city,
      country: order.country,
    });
    if (!nearest) throw new ShippingError("Fant ikke noe hentested i nærheten av kunden.");
    partner = toServicePartner(nearest);
  }

  const data = await call<{
    consignment?: { id: number; number?: string; numberWithChecksum?: string; consignmentPdf?: string; trackingUrl?: string };
  }>("/consignments", { method: "POST", body: consignmentRequest(order, weightGrams, choice, await senderWithSize(options.size), partner, services, options.test), sender });
  const c = data.consignment;
  if (!c) throw new ShippingError("Profrakt returnerte ingen sending.");
  const trackingNumber = c.numberWithChecksum ?? c.number ?? "";
  return {
    id: String(c.id),
    trackingNumber,
    trackingUrl: c.trackingUrl ?? (trackingNumber ? trackingUrl(trackingNumber) : ""),
    labelUrl: c.consignmentPdf ?? "",
  };
}

/** Posten/Bring tracking page, for orders where the carrier gave no link */
export function trackingUrl(trackingNumber: string): string {
  return `https://sporing.posten.no/sporing/${encodeURIComponent(trackingNumber)}`;
}
