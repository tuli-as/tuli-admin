"use client";

import type { CustomerDetails } from "../../../api/checkout";

// Name, e-mail, mobile and address before Vipps, in the standard template's cart (2026-11-28). Stripe asks
// for them on its own page; Vipps does not unless the business has Vipps Login on its sales unit, so the
// customer gives them here.
// Without them a Vipps order had no address to send the parcel to. Remembered on the device.

const KEY = "tuli-vipps-detaljer";

export const EMPTY_DETAILS: CustomerDetails = { name: "", email: "", phone: "", addressLine1: "", postalCode: "", city: "" };

/** Details from the last Vipps purchase on this device, so a returning customer types less */
export function rememberedDetails(): CustomerDetails {
  try {
    return { ...EMPTY_DETAILS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return EMPTY_DETAILS;
  }
}

export function rememberDetails(details: CustomerDetails) {
  try {
    localStorage.setItem(KEY, JSON.stringify(details));
  } catch {
    // Private mode or storage blocked: nothing to remember
  }
}

const input = "mt-1 h-11 w-full rounded-xl border bg-background px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";
const label = "block text-sm font-medium text-foreground/80";

export default function VippsDetails({ value, onChange, pickup }: { value: CustomerDetails; onChange: (v: CustomerDetails) => void; pickup: boolean }) {
  const field = (key: keyof CustomerDetails) => ({
    id: `vipps-${key}`,
    name: key,
    value: value[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: e.target.value }),
    className: input,
  });

  return (
    <div className="mt-5 space-y-3">
      <p className="text-sm text-foreground/70">{pickup ? "Hvem henter, og hvor sender vi kvitteringen?" : "Hvor skal pakken sendes?"}</p>
      <div>
        <label htmlFor="vipps-name" className={label}>
          Navn
        </label>
        <input {...field("name")} autoComplete="name" required />
      </div>
      <div>
        <label htmlFor="vipps-email" className={label}>
          E-post (for kvitteringen)
        </label>
        <input {...field("email")} type="email" autoComplete="email" inputMode="email" required />
      </div>
      <div>
        <label htmlFor="vipps-phone" className={label}>
          Mobilnummer
        </label>
        <input {...field("phone")} type="tel" autoComplete="tel" inputMode="tel" required />
      </div>
      {!pickup && (
        <>
          <div>
            <label htmlFor="vipps-addressLine1" className={label}>
              Adresse
            </label>
            <input {...field("addressLine1")} autoComplete="address-line1" required />
          </div>
          <div className="grid grid-cols-[7.5rem_1fr] gap-3">
            <div>
              <label htmlFor="vipps-postalCode" className={label}>
                Postnummer
              </label>
              <input {...field("postalCode")} autoComplete="postal-code" inputMode="numeric" maxLength={4} required />
            </div>
            <div>
              <label htmlFor="vipps-city" className={label}>
                Sted
              </label>
              <input {...field("city")} autoComplete="address-level2" required />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
