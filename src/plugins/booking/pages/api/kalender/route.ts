import { getBookingByPublicId } from "../../../lib/data";
import { siteConstants } from "@/lib/tenant/site-constants";

// A calendar file (.ics) for a booking, linked from the confirmation e-mail and Mine timer. The id
// is the booking's unguessable public id; the file holds only what is in the e-mail.

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const booking = await getBookingByPublicId(id);
  if (!booking || booking.status === "cancelled") return new Response("Fant ikke timen", { status: 404 });
  const site = await siteConstants();
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${escape(site.BRAND_NAME)}//Booking//NO`,
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${booking.publicId}@${site.SITE_HOST}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(booking.startsAt)}`,
    `DTEND:${stamp(booking.endsAt)}`,
    `SUMMARY:${escape(`${booking.serviceName} – ${site.BRAND_NAME}`)}`,
    `LOCATION:${escape(site.ADDRESS)}`,
    `DESCRIPTION:${escape(`Endre eller avbestille: ${site.SITE_URL}/konto/timer`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="time-${booking.startsAt.toISOString().slice(0, 10)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
