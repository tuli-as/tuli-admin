import { ON_REQUEST_IDS, PLUGIN_RULES, REQUEST_OFFERED, SELF_SERVE_IDS } from "@/plugins/registry";
import type { TenantModules, TenantSettings } from "./types";

// What a business can switch on itself, and what its industry suggests when it signs up. Kasse and
// journal are not here: they need hardware, agreements and a database of their own, so the business
// asks for them and Tuli sets them up (Innstillinger → Funksjoner). Pure code, no server.

export type Industry = "klinikk" | "salong" | "butikk" | "nettbutikk" | "annet";

export const INDUSTRY_LABELS: Record<Industry, string> = {
  // Two since 2026-11-28 (simulering): a salon got the clinic's words, and was offered the journal
  klinikk: "Klinikk (helse, hud og kropp)",
  salong: "Frisør, salong eller studio",
  butikk: "Butikk med lokale",
  nettbutikk: "Nettbutikk",
  annet: "Annet",
};

/** Modules a business switches on and off itself, in the order of Funksjoner (`selfServe` in each plugin's manifest) */
export const SELF_SERVE_MODULES = SELF_SERVE_IDS;

/**
 * What a function needs before it can be switched on, and what follows it (Funksjoner shows the same), from the
 * manifests: booking books treatments, so it switches them on and keeps them on (`follows`); discount codes are
 * typed in the online shop's cart, so they need it (`needs`).
 */
export const MODULE_RULES = PLUGIN_RULES;

/** Modules a business asks Tuli for (`onRequest` in the manifest) */
export const ON_REQUEST_MODULES = ON_REQUEST_IDS;

export const isSelfServe = (m: string): m is (typeof SELF_SERVE_MODULES)[number] => (SELF_SERVE_MODULES as readonly string[]).includes(m);
export const isOnRequest = (m: string): m is (typeof ON_REQUEST_MODULES)[number] => (ON_REQUEST_MODULES as readonly string[]).includes(m);

/** Whether the business has this function, or can ask Tuli for it (`offered` in the manifest) */
export function hasOrCanAsk(module: string, t: { modules: TenantModules; settings: Pick<TenantSettings, "industry"> }): boolean {
  if (t.modules[module as keyof TenantModules]) return true;
  const offered = REQUEST_OFFERED[module];
  if (offered === false) return false;
  return !offered || !t.settings.industry || offered.includes(t.settings.industry);
}

/** Switched on from the start; the business can change it under Funksjoner */
export function suggestedModules(industry: Industry): TenantModules {
  const base: TenantModules = { pages: true };
  switch (industry) {
    case "klinikk":
    case "salong":
      return { ...base, booking: true, treatments: true, giftCards: true, campaigns: true };
    case "butikk":
      return { ...base, shop: true, giftCards: true, discountCodes: true };
    case "nettbutikk":
      return { ...base, shop: true, discountCodes: true, giftCards: true, newsletter: true };
    default:
      // «Annet»: a workshop, a studio, someone who holds courses (simulering 2026-11-28)
      return { ...base, courses: true };
  }
}

/** Only modules the business may switch on itself, whatever the browser sent */
export function onlySelfServe(modules: Record<string, unknown>): TenantModules {
  const out: TenantModules = {};
  for (const m of SELF_SERVE_MODULES) if (modules[m] === true) out[m] = true;
  return out;
}

const SCHEMA: Record<Industry, NonNullable<TenantSettings["schema"]>["type"]> = { klinikk: "LocalBusiness", salong: "LocalBusiness", butikk: "Store", nettbutikk: "Store", annet: "LocalBusiness" };

/**
 * Where a new website starts, per industry (simulering 2026-11-28, V6: every industry got the same brown
 * page and «Velkommen til …»): its colour, and a line under the name that promises nothing the business
 * has not said. The owner changes both in the builder; Kom i gang counts the colour as chosen only when
 * it is another than this one.
 */
export const STARTER: Record<Industry, { color: string; line: (city: string) => string }> = {
  klinikk: { color: "#3E5F5B", line: (city) => `Behandlinger${city ? ` i ${city}` : ""}. Bestill time på nett.` },
  salong: { color: "#5E3B4C", line: (city) => `${city ? `I ${city}. ` : ""}Bestill time på nett, når det passer deg.` },
  butikk: { color: "#3D4C3A", line: (city) => (city ? `Kom innom butikken i ${city}, eller handle på nett.` : "Kom innom butikken, eller handle på nett.") },
  nettbutikk: { color: "#2E3F5C", line: () => "Handle hos oss på nett." },
  annet: { color: "#4B4237", line: (city) => (city ? `Velkommen til oss i ${city}.` : "Velkommen til oss.") },
};

/** «Storgata 1, 0155 Oslo» → «Oslo» */
export const cityIn = (address: string) => /\b\d{4}\s+([^,]+)$/.exec(address.trim())?.[1]?.trim() ?? "";

/** The settings a new business starts with: what the sign-up knows, and the rest empty */
export function initialSettings(input: { siteUrl: string; companyName: string; orgNumber: string; address: string; email: string; industry: Industry }): TenantSettings {
  return {
    siteUrl: input.siteUrl,
    companyName: input.companyName,
    orgNumber: input.orgNumber,
    phone: "",
    email: input.email,
    address: input.address,
    openingHours: [],
    shipping: { freeThreshold: null, cost: 0 },
    stripeConnectAllowed: true,
    schema: { type: SCHEMA[input.industry] },
    industry: input.industry,
    brand: { logo: "", themeColor: STARTER[input.industry].color },
    content: { hero: { text: STARTER[input.industry].line(cityIn(input.address)) } },
    seo: { title: input.companyName, titleTemplate: `%s | ${input.companyName}`, description: "" },
  };
}
