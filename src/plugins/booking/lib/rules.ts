// Booking rules per business (Admin → Booking → Oppsett), stored in app_settings. No server code
// here, so the admin form can import the defaults.

export interface BookingRules {
  /** Minutes between start times offered to customers */
  stepMin: number;
  /** Customers cannot book closer to the start than this */
  minNoticeHours: number;
  /** How far ahead customers can book */
  maxDaysAhead: number;
  /** Customers can cancel themselves until this many hours before; a paid booking is then refunded */
  cancelHours: number;
  /** Fee for not showing up or cancelling too late (øre); 0 = no fee */
  noShowFeeOre: number;
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  stepMin: 15,
  minNoticeHours: 2,
  maxDaysAhead: 60,
  cancelHours: 24,
  noShowFeeOre: 0,
};

export const STEP_CHOICES = [5, 10, 15, 30, 60];

/** Index 0 = Monday (weekday 1) */
export const WEEKDAYS = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];

/**
 * The working hours a new person starts with: Monday to Friday 09–17, as «Sett opp timebestilling» gives
 * (simulering 2026-11-29, V13: a new person started without any)
 */
export const DEFAULT_HOURS: { weekday: number; startMin: number; endMin: number }[] = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startMin: 9 * 60, endMin: 17 * 60 }));

/**
 * A bookable service with the price list item it is made from: «Klipp: Kort hår». Just the name when it
 * says it already (simulering 2026-11-29, V13: «Første konsultasjon: Første konsultasjon»).
 */
export function serviceLabel(treatment: string, name: string): string {
  const t = treatment.trim();
  if (!t || name.trim().toLowerCase().startsWith(t.toLowerCase())) return name;
  return `${t}: ${name}`;
}

/** A fee may be sent for a no-show, or for a booking the clinic cancelled closer to the start than the deadline (not the customer's own cancellation, which is always in time, nor an expired hold) */
export function feeReason(
  b: { status: string; startsAt: Date; cancelledAt: Date | null; cancelledBy: string },
  cancelHours: number
): "no_show" | "late" | null {
  if (b.status === "no_show") return "no_show";
  // Cancelled by the customer on the web, by the system, or by the business itself («Vi avlyser»): no fee
  if (b.status !== "cancelled" || !b.cancelledAt || b.cancelledBy === "kunde" || b.cancelledBy === "system" || b.cancelledBy.startsWith("bedrift:")) return null;
  return b.startsAt.getTime() - b.cancelledAt.getTime() < cancelHours * 3600_000 ? "late" : null;
}
