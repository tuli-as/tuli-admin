// A carrier pickup point (post office, shop counter, parcel locker) the customer picked in the
// cart. Shared by the cart (browser), the order and the shipping label.

export interface PickupPoint {
  /** The carrier's id for the pickup point */
  number: string;
  customerNumber: string;
  name: string;
  address1: string;
  postcode: string;
  city: string;
  country: string;
  distanceKm?: number;
}

/** "Name, street, 0356 Oslo" */
export function pickupPointLine(p: Pick<PickupPoint, "name" | "address1" | "postcode" | "city">): string {
  return [p.name, p.address1, `${p.postcode} ${p.city}`.trim()].filter(Boolean).join(", ");
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Pickup point sent from the browser: keep only known fields of sensible length */
export function cleanPickupPoint(value: unknown): PickupPoint | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const point: PickupPoint = {
    number: text(v.number, 40),
    customerNumber: text(v.customerNumber, 40),
    name: text(v.name, 120),
    address1: text(v.address1, 120),
    postcode: text(v.postcode, 10),
    city: text(v.city, 60),
    country: text(v.country, 2).toUpperCase() || "NO",
  };
  return point.number && point.name && point.postcode ? point : null;
}
