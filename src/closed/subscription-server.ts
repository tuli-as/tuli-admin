import "server-only";
import type { SubscriptionEvents } from "@/lib/live/define";

// Ingen abonnementer som må få vite om nye brukere eller en slettet bedrift
export const SUBSCRIPTION_EVENTS: SubscriptionEvents | null = null;
