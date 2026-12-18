import "server-only";
import type Stripe from "stripe";
import { headers } from "next/headers";
import { customerGate } from "@/lib/live/gate";
import { getStripe, isStripeConfigured, platformFeeOre } from "@/lib/stripe/config";
import { definePluginPayments as defineCore, type PluginPayments } from "@/plugins/define-payments";
import { PLUGIN_ACCESS, type PluginId } from "@/plugins/registry";

// Tilgangen «betaling»: kunden betaler på betalingssiden til Stripe, til bedriftens egen konto. Pluginen ser aldri
// nøklene eller kortet, og kan ikke gi penger tilbake: det gjør bedriften. Betalingen kjennes igjen på pluginens id
// (`metadata.kind`) og referansen pluginen selv valgte, så en plugin får aldri andres betalinger.

export interface Payment {
  /** Referansen fra startPayment */
  reference: string;
  amountOre: number;
}

/**
 * Det som skjer når en betaling er ferdig (src/plugins/<id>/payments.ts). `paid` kan komme flere ganger for samme
 * betaling (fra Stripe, og når kunden kommer tilbake), så den må tåle det. `failed`: avbrutt, feilet eller gått ut.
 */
export function definePluginPayments({ id, paid, failed }: { id: string; paid: (payment: Payment) => Promise<void>; failed?: (payment: Payment) => Promise<void> }): PluginPayments {
  const of = (session: Stripe.Checkout.Session): Payment | null => {
    const reference = session.metadata?.reference;
    return reference ? { reference, amountOre: session.amount_total ?? 0 } : null;
  };
  return defineCore({
    id: id as PluginId,
    checkout: {
      [id]: {
        paid: async (session) => {
          const payment = of(session);
          if (!payment) return false;
          await paid(payment);
          return true;
        },
        // Alltid satt: uten den ville en avbrutt betaling gått videre til ordrene i nettbutikken
        failed: async (session) => {
          const payment = of(session);
          if (payment) await failed?.(payment);
        },
      },
    },
  });
}

export interface StartPayment {
  /** Pluginens egen id */
  plugin: string;
  /** Det pluginen kjenner igjen kjøpet på, for eksempel id-en til raden. Ikke navn eller e-post. */
  reference: string;
  /** Det kunden ser på betalingssiden og kvitteringen fra Stripe */
  title: string;
  amountOre: number;
  email?: string;
  /** Stiene på nettsiden kunden kommer tilbake til, betalt eller avbrutt */
  successPath: string;
  cancelPath: string;
  /** Minutter til betalingen går ut: 30 til 1440 (Stripes grenser) */
  expiresMinutes?: number;
}

/** Lager betalingen og gir adressen kunden sendes til. Stripe legger til `?betaling=` på successPath (se confirmPayment). */
export async function startPayment(p: StartPayment): Promise<{ url: string } | { error: string }> {
  // Betalingen går til den som eier id-en, så en plugin kan ikke starte en i navnet til en annen av kjernens
  if (!PLUGIN_ACCESS[p.plugin as PluginId]?.access.includes("betaling")) throw new Error(`${p.plugin} har ikke tilgangen «betaling» i manifestet`);
  if (!Number.isInteger(p.amountOre) || p.amountOre < 300) return { error: "Beløpet må være minst 3 kroner." };
  if (![p.successPath, p.cancelPath].every((path) => path.startsWith("/") && !path.startsWith("//"))) return { error: "Adressene må være på bedriftens egen nettside." };
  // Ingen betaling før bedriften er live og nettsiden er åpen, som ellers på nettsiden
  const closed = await customerGate();
  if (closed) return { error: closed };
  if (!(await isStripeConfigured())) return { error: "Betaling på nett er ikke åpnet ennå." };
  try {
    const h = await headers();
    const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    const feeOre = await platformFeeOre(p.amountOre);
    const session = await (await getStripe()).checkout.sessions.create({
      mode: "payment",
      locale: "nb",
      currency: "nok",
      client_reference_id: `${p.plugin}-${p.reference}`,
      metadata: { kind: p.plugin, reference: p.reference },
      customer_email: p.email || undefined,
      expires_at: Math.floor(Date.now() / 1000) + Math.min(Math.max(p.expiresMinutes ?? 30, 30), 1440) * 60,
      ...(feeOre > 0 ? { payment_intent_data: { application_fee_amount: feeOre } } : {}),
      line_items: [{ quantity: 1, price_data: { currency: "nok", unit_amount: p.amountOre, product_data: { name: p.title } } }],
      success_url: `${baseUrl}${p.successPath}${p.successPath.includes("?") ? "&" : "?"}betaling={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}${p.cancelPath}`,
    });
    return session.url ? { url: session.url } : { error: "Kunne ikke starte betalingen. Prøv igjen om litt." };
  } catch (error) {
    console.error("[plugin] could not start Stripe Checkout", { plugin: p.plugin, reference: p.reference, error: String(error) });
    return { error: "Kunne ikke starte betalingen. Prøv igjen om litt." };
  }
}

/** På siden kunden kommer tilbake til: sjekker `betaling` hos Stripe, så kjøpet er på plass selv om beskjeden derfra er forsinket */
export async function confirmPayment(session: string): Promise<boolean> {
  try {
    // Hentes først her: den leser pluginenes betalinger, som igjen leser denne filen
    const { syncPaidSession } = await import("@/lib/stripe/checkout");
    return await syncPaidSession(session);
  } catch (error) {
    console.error("[plugin] could not confirm the payment", { error: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}
