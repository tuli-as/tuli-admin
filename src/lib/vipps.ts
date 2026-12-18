import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getTenantId, tenantSecret } from "@/lib/tenant/context";

// Vipps MobilePay ePayment API (https://developer.vippsmobilepay.com/docs/APIs/epayment-api/).
// The sales unit is set to reserve: a payment is AUTHORIZED at checkout and captured when the
// order is shipped (Vipps' rule for physical goods). Profile sharing gives us the customer's
// name, address, phone and e-mail, so there is no address form.
//
// Keys per business, in the register:
//   VIPPS_CLIENT_ID, VIPPS_CLIENT_SECRET, VIPPS_SUBSCRIPTION_KEY   API keys for the sales unit
//   VIPPS_MSN                                                      merchant serial number
//   VIPPS_TEST=true                                                use the test environment

interface VippsKeys {
  clientId: string;
  clientSecret: string;
  subscriptionKey: string;
  msn: string;
  base: string;
}

async function vippsKeys(): Promise<VippsKeys | null> {
  const [clientId, clientSecret, subscriptionKey, msn, test] = await Promise.all(
    ["VIPPS_CLIENT_ID", "VIPPS_CLIENT_SECRET", "VIPPS_SUBSCRIPTION_KEY", "VIPPS_MSN", "VIPPS_TEST"].map(tenantSecret)
  );
  if (!clientId || !clientSecret || !subscriptionKey || !msn) return null;
  return { clientId, clientSecret, subscriptionKey, msn, base: test === "true" ? "https://apitest.vipps.no" : "https://api.vipps.no" };
}

export const isVippsConfigured = async () => Boolean(await vippsKeys());

export class VippsError extends Error {
  constructor(
    message: string,
    readonly status = 0
  ) {
    super(message);
  }
}

const systemHeaders = {
  "Vipps-System-Name": "tuli-plattform",
  "Vipps-System-Version": "1.0.0",
  "Vipps-System-Plugin-Name": "tuli-nextjs",
  "Vipps-System-Plugin-Version": "1.0.0",
};

/**
 * Access tokens per sales unit and keys: the merchant serial number alone is not enough, because a token made with one
 * business's keys must never be used for another business that enters the same number
 */
const tokens = new Map<string, { value: string; expires: number }>();
const tokenKey = (keys: VippsKeys) => createHash("sha256").update([keys.base, keys.msn, keys.clientId, keys.clientSecret, keys.subscriptionKey].join("\n")).digest("base64url");

async function accessToken(keys: VippsKeys): Promise<string> {
  const cached = tokens.get(tokenKey(keys));
  if (cached && cached.expires > Date.now() + 60_000) return cached.value;
  const response = await fetch(`${keys.base}/accesstoken/get`, {
    method: "POST",
    headers: {
      client_id: keys.clientId,
      client_secret: keys.clientSecret,
      "Ocp-Apim-Subscription-Key": keys.subscriptionKey,
      "Merchant-Serial-Number": keys.msn,
      ...systemHeaders,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("[vipps] access token refused", { status: response.status, body: (await response.text()).slice(0, 300) });
    throw new VippsError("Fikk ikke kontakt med Vipps (tilgangsnøkkel).", response.status);
  }
  const data = (await response.json()) as { access_token: string; expires_in: string | number };
  const token = { value: data.access_token, expires: Date.now() + Number(data.expires_in) * 1000 };
  tokens.set(tokenKey(keys), token);
  return token.value;
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const keys = await vippsKeys();
  if (!keys) throw new VippsError("Vipps er ikke satt opp.");
  const response = await fetch(`${keys.base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(keys)}`,
      "Ocp-Apim-Subscription-Key": keys.subscriptionKey,
      "Merchant-Serial-Number": keys.msn,
      "Content-Type": "application/json",
      ...(method === "POST" ? { "Idempotency-Key": randomUUID() } : {}),
      ...systemHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    console.error("[vipps] request failed", { method, path, status: response.status, body: text.slice(0, 500) });
    let detail = "";
    try {
      const err = JSON.parse(text) as { title?: string; detail?: string };
      detail = err.detail || err.title || "";
    } catch {
      // not JSON
    }
    throw new VippsError(detail || `Vipps svarte ${response.status}`, response.status);
  }
  return (text ? JSON.parse(text) : null) as T;
}

// Payments

export type VippsState = "CREATED" | "ABORTED" | "EXPIRED" | "AUTHORIZED" | "TERMINATED";

interface VippsAmount {
  currency: string;
  value: number;
}

export interface VippsPayment {
  reference: string;
  state: VippsState;
  amount: VippsAmount;
  aggregate: { authorizedAmount: VippsAmount; cancelledAmount: VippsAmount; capturedAmount: VippsAmount; refundedAmount: VippsAmount };
  pspReference?: string;
  userDetails?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    mobileNumber?: string;
    addresses?: { addressLine1: string; addressLine2?: string; city: string; postCode: string; country: string }[];
  };
}

/** A reference Vipps accepts (8–64 of a–z, 0–9 and dashes), unique per order attempt: "linde-123-ab12cd34" */
export const newReference = async (orderId: number) => `${await getTenantId()}-${orderId}-${randomUUID().slice(0, 8)}`;

export async function createPayment(input: {
  reference: string;
  amountOre: number;
  description: string;
  returnUrl: string;
  /**
   * The customer's mobile number (47XXXXXXXX) when the business asked for the details itself. Then
   * Vipps is not asked to share the profile (which needs Vipps Login on the sales unit).
   */
  phone?: string;
}): Promise<{ redirectUrl: string }> {
  return call("POST", "/epayment/v1/payments", {
    amount: { currency: "NOK", value: input.amountOre },
    paymentMethod: { type: "WALLET" },
    reference: input.reference,
    userFlow: "WEB_REDIRECT",
    returnUrl: input.returnUrl,
    paymentDescription: input.description.slice(0, 100),
    ...(input.phone
      ? { customer: { phoneNumber: input.phone } }
      : // The customer shares these in the app instead of filling in a form
        { profile: { scope: "name phoneNumber address email" } }),
  });
}

/**
 * A payment in the shop or clinic (the cash register): Vipps shows a QR code the customer scans in
 * the app. redirectUrl is then the address of the QR code image.
 */
export async function createQrPayment(input: { reference: string; amountOre: number; description: string }): Promise<{ redirectUrl: string }> {
  return call("POST", "/epayment/v1/payments", {
    amount: { currency: "NOK", value: input.amountOre },
    paymentMethod: { type: "WALLET" },
    reference: input.reference,
    userFlow: "QR",
    qrFormat: { format: "IMAGE/SVG+XML", size: 512 },
    customerInteraction: "CUSTOMER_PRESENT",
    paymentDescription: input.description.slice(0, 100),
  });
}

/** A Norwegian mobile number as Vipps wants it (47XXXXXXXX), or undefined when it is not one */
export function vippsPhone(phone: string): string | undefined {
  const digits = phone.replace(/\D/g, "").replace(/^0047/, "47");
  if (/^[49]\d{7}$/.test(digits)) return `47${digits}`;
  if (/^47[49]\d{7}$/.test(digits)) return digits;
  return undefined;
}

export const getPayment = (reference: string) => call<VippsPayment>("GET", `/epayment/v1/payments/${encodeURIComponent(reference)}`);

const money = (value: number) => ({ modificationAmount: { currency: "NOK", value } });

export const capturePayment = (reference: string, amountOre: number) =>
  call("POST", `/epayment/v1/payments/${encodeURIComponent(reference)}/capture`, money(amountOre));

export const cancelPayment = (reference: string) => call("POST", `/epayment/v1/payments/${encodeURIComponent(reference)}/cancel`, {});

export const refundPayment = (reference: string, amountOre: number) =>
  call("POST", `/epayment/v1/payments/${encodeURIComponent(reference)}/refund`, money(amountOre));

// Webhooks

export const WEBHOOK_EVENTS = [
  "epayments.payment.authorized.v1",
  "epayments.payment.aborted.v1",
  "epayments.payment.expired.v1",
  "epayments.payment.terminated.v1",
];

export const listWebhooks = () => call<{ webhooks: { id: string; url: string; events: string[] }[] }>("GET", "/webhooks/v1/webhooks");
export const registerWebhook = (url: string) => call<{ id: string; secret: string }>("POST", "/webhooks/v1/webhooks", { url, events: WEBHOOK_EVENTS });
export const deleteWebhook = (id: string) => call("DELETE", `/webhooks/v1/webhooks/${id}`);

/**
 * Checks that a webhook came from Vipps: the body hash, and an HMAC-SHA256 signature over
 * "POST\n<path and query>\n<x-ms-date>;<host>;<x-ms-content-sha256>".
 */
export function verifyWebhook(input: { body: string; pathAndQuery: string; host: string; headers: Headers; secret: string }): boolean {
  const contentHash = createHash("sha256").update(input.body).digest("base64");
  if (input.headers.get("x-ms-content-sha256") !== contentHash) return false;
  const date = input.headers.get("x-ms-date") ?? "";
  const signature = /Signature=([^&\s]+)/.exec(input.headers.get("authorization") ?? "")?.[1] ?? "";
  const toSign = `POST\n${input.pathAndQuery}\n${date};${input.host};${contentHash}`;
  const given = Buffer.from(signature);
  // The secret is used as text in Vipps' examples; accept it base64-decoded too, to be safe
  return [Buffer.from(input.secret), Buffer.from(input.secret, "base64")].some((key) => {
    const expected = Buffer.from(createHmac("sha256", key).update(toSign).digest("base64"));
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
}
