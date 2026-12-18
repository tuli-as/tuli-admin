import { NextResponse } from "next/server";
import { getBookingByPublicId } from "../../../lib/data";
import { abandonHeldBooking } from "../../../lib/payment";

// Where Stripe sends the customer who leaves the payment page without paying: the held time is
// freed straight away (instead of after the hold runs out) and the customer goes back to the times.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const booking = await getBookingByPublicId(url.searchParams.get("id") ?? "");
  if (booking) await abandonHeldBooking(booking.id);
  const back = booking?.serviceId ? `/bestill?tjeneste=${booking.serviceId}&avbrutt=1` : "/bestill";
  return NextResponse.redirect(new URL(back, url.origin), 303);
}
