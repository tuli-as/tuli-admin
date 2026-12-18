import "server-only";
import { getTenant } from "./context";
import type { Tenant } from "./registry";
import { cityOf } from "./copy";
import { wordsFor } from "./words";

// The current business's contact details and shop settings under the names the code has always
// used (they were constants when there was one business):
//   const { PHONE, EMAIL } = await siteConstants();
// Client components get the values they need as props from their server component.

export async function siteConstants() {
  return constantsOf(await getTenant());
}

/** The same for a business that is already at hand (the owner's preview, with its draft: render.ts) */
export function constantsOf(tenant: Pick<Tenant, "name" | "settings" | "modules">) {
  const s = tenant.settings;
  return {
    BRAND_NAME: tenant.name,
    SITE_URL: s.siteUrl.replace(/\/$/, ""),
    SITE_HOST: new URL(s.siteUrl).host,
    COMPANY_NAME: s.companyName,
    ORG_NUMBER: s.orgNumber,
    OPENING_HOURS: s.openingHours,
    /** The booking page: our own (module booking) or the external booking system */
    BOOKING_URL: tenant.modules.booking ? "/bestill" : (s.bookingUrl ?? ""),
    INSTAGRAM_HANDLE: s.instagramHandle ?? "",
    INSTAGRAM_URL: s.instagramUrl ?? "",
    /** null: no free shipping */
    FREE_SHIPPING_THRESHOLD: s.shipping.freeThreshold,
    SHIPPING_COST: s.shipping.cost,
    /** The business has set its shipping price (Admin → Frakt); those set up by Tuli always have */
    SHIPPING_SET: s.shipping.setAt != null || !s.industry,
    PICKUP_LABEL: s.shipping.pickupLabel || "Hentes hos oss",
    PHONE: s.phone ?? "",
    /** The industry's words: «klinikken», «behandler» … (words.ts) */
    WORDS: wordsFor(s),
    EMAIL: s.email,
    ADDRESS: s.address,
    /** From the address: «2317 Hamar» → «Hamar» */
    CITY: cityOf(s.address),
    CLUB_NAME: s.club?.name ?? "",
    CLUB_WELCOME_CODE: s.club?.welcomeCode ?? "",
    // A business that has not set its own gets these, so gift cards can be sold and made in the admin
    // from the moment the function is switched on (with 0 and 0 nothing could be)
    GIFT_CARD_AMOUNTS: s.giftCards?.amounts ?? [500, 1000, 1500, 2000],
    GIFT_CARD_MIN: s.giftCards?.min ?? 100,
    GIFT_CARD_MAX: s.giftCards?.max ?? 10000,
    GIFT_CARD_VALID_YEARS: s.giftCards?.validYears ?? 1,
    /** "LINDE" in LINDE-7KQ4-M2XP, empty when the business has none */
    GIFT_CARD_CODE_PREFIX: s.giftCards?.codePrefix ?? "",
    GIFT_CARD_USAGE: s.giftCards?.usage || "Gavekortet kan brukes i nettbutikken.",
    LOGO: s.brand?.logo ?? "",
  };
}

export type SiteConstants = Awaited<ReturnType<typeof siteConstants>>;
