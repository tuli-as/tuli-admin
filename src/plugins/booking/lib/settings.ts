import "server-only";
import { getSetting, setSetting } from "@/lib/settings";
import { DEFAULT_BOOKING_RULES, type BookingRules } from "./rules";

const KEY = "booking-settings";

export async function getBookingRules(): Promise<BookingRules> {
  try {
    const raw = await getSetting(KEY);
    return raw ? { ...DEFAULT_BOOKING_RULES, ...(JSON.parse(raw) as Partial<BookingRules>) } : DEFAULT_BOOKING_RULES;
  } catch {
    return DEFAULT_BOOKING_RULES;
  }
}

export const saveBookingRules = (rules: BookingRules) => setSetting(KEY, JSON.stringify(rules));
