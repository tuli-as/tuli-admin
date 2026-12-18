import "server-only";
import type { CheckoutHandler, PluginPayments, VippsHandler } from "./define-payments";
import shop from "./shop/payments";
import giftCards from "./giftCards/payments";
import booking from "./booking/payments";
import courses from "./courses/payments";

// Hvem som eier hvilken betaling (src/plugins/<id>/payments.ts, docs/plugins.md fase 3). Bare på serveren.

export type { CheckoutHandler, PluginPayments, VippsHandler } from "./define-payments";

const PAYMENTS: PluginPayments[] = [shop, giftCards, booking, courses];

// To plugins kan ikke eie samme kind, og bare én kan ta Checkout uten kind: da ville betalingen gått til feil sted
const kinds = PAYMENTS.flatMap((p) => Object.keys(p.checkout ?? {}));
const twice = kinds.filter((k, i) => kinds.indexOf(k) !== i);
if (twice.length) throw new Error(`To plugins eier samme betaling: ${twice.join(", ")}`);
if (PAYMENTS.filter((p) => p.checkoutDefault).length > 1) throw new Error("Bare én plugin kan ta Checkout uten kind");

/** Stripe Checkout etter `metadata.kind` */
const BY_KIND: Record<string, CheckoutHandler> = Object.fromEntries(PAYMENTS.flatMap((p) => Object.entries(p.checkout ?? {})));

/** Checkout uten egen kind: ordrene i nettbutikken */
const DEFAULT: CheckoutHandler | undefined = PAYMENTS.find((p) => p.checkoutDefault)?.checkoutDefault;

/** Den som eier en Checkout, ut fra `metadata.kind`; ukjent kind går til ordrene, som før */
export const checkoutHandler = (kind: string | undefined): CheckoutHandler | undefined => (kind ? BY_KIND[kind] : undefined) ?? DEFAULT;

/** Det som frigjør en Checkout som feilet eller gikk ut */
export const checkoutFailed = (kind: string | undefined): CheckoutHandler["failed"] => (kind ? BY_KIND[kind]?.failed : undefined) ?? DEFAULT?.failed;

/** Vipps-betalingene som ikke er ordrer, i rekkefølgen pluginene står */
export const VIPPS_HANDLERS: VippsHandler[] = PAYMENTS.flatMap((p) => p.vipps ?? []);
