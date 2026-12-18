import { definePluginPayments } from "../define-payments";

// A booking paid when it is made, and the fee for a no-show or a late cancellation (src/plugins/booking/lib/payment.ts)
export default definePluginPayments({
  id: "booking",
  checkout: {
    booking: {
      paid: async (session) => {
        const { markBookingPaid } = await import("./lib/payment");
        await markBookingPaid(session);
        return true;
      },
      failed: async (session) => {
        const { releaseHeldBooking } = await import("./lib/payment");
        await releaseHeldBooking(Number(session.metadata?.bookingId));
      },
    },
    booking_fee: {
      paid: async (session) => {
        const { markFeePaid } = await import("./lib/payment");
        await markFeePaid(session);
        return true;
      },
    },
  },
  // A booking paid with Vipps
  vipps: [
    {
      reference: /-t\d+-/,
      sync: async (reference) => {
        const { syncBookingVipps } = await import("./lib/payment");
        await syncBookingVipps(reference);
      },
    },
  ],
});
