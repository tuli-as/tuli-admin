import { describe, expect, it } from "vitest";
import { headerCta } from "./site-design";
import type { TenantModules } from "./types";

const EXTERNAL = "https://booking.example.com/klinikken";
const open = { treatments: true, booking: true } as TenantModules;
// What the site gets when the booking is hidden from the visitors (settings.hiddenOnSite), or off
const hidden = { treatments: true, booking: false } as TenantModules;
const nav = (cta: { label: string; href: string; show: boolean } | null) => ({ items: [], cta });

describe("the button at the top right", () => {
  it("goes where the business takes bookings until the owner has saved a menu", () => {
    expect(headerCta(undefined, hidden, EXTERNAL)).toEqual({ label: "Bestill time", href: EXTERNAL });
    expect(headerCta(undefined, open, "/bestill")).toEqual({ label: "Bestill time", href: "/bestill" });
  });

  it("stays when the builder has saved /bestill while the booking is hidden (a customer's first publish)", () => {
    expect(headerCta(nav({ label: "Bestill time", href: "/bestill", show: true }), hidden, EXTERNAL)).toEqual({ label: "Bestill time", href: EXTERNAL });
  });

  it("goes to /bestill once the booking is open, and keeps the owner's words", () => {
    expect(headerCta(nav({ label: "Book nå", href: "/bestill", show: true }), open, "/bestill")).toEqual({ label: "Book nå", href: "/bestill" });
  });

  it("is gone when the owner has switched it off, or it has nowhere to go", () => {
    expect(headerCta(nav(null), hidden, EXTERNAL)).toBeNull();
    expect(headerCta(nav({ label: "Bestill time", href: "/bestill", show: false }), hidden, EXTERNAL)).toBeNull();
    expect(headerCta(nav({ label: "Bestill time", href: "/bestill", show: true }), hidden, "")).toBeNull();
    expect(headerCta(nav({ label: "Nettbutikk", href: "/produkter", show: true }), hidden, EXTERNAL)).toBeNull();
  });
});
