"use server";

import { customerGate } from "@/lib/live/gate";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/customer";
import { afterForTenant, hasModule } from "@/lib/tenant/context";
import { createBooking, getBookingService } from "../../../lib/data";
import { canPayOnline, startOnlineBooking, type OnlineMethod } from "../../../lib/payment";
import { sendBookingConfirmedEmails } from "@/lib/email/notify";
import { normalizeMobile } from "@/lib/phone";
import { getWords } from "@/lib/tenant/get-words";

// The customer books a time on /bestill, and pays in the clinic or online now (card through Stripe,
// Vipps, and gift cards). An online booking holds the time until it is paid (src/plugins/booking/lib/payment.ts).

export interface BookState {
  error?: string;
}

export async function bookTime(_prev: BookState, formData: FormData): Promise<BookState> {
  if (!(await hasModule("booking"))) return { error: "Timebestilling er ikke tilgjengelig." };
  const closed = await customerGate();
  if (closed) return { error: closed };
  const customer = await getCustomer();
  if (!customer) return { error: "Logg inn for å bestille." };
  const service = await getBookingService(Number(formData.get("serviceId")), { published: true });
  if (!service) return { error: "Dette kan ikke bestilles på nett akkurat nå." };
  const online = service.onlinePayment === "required" || (service.onlinePayment === "optional" && formData.get("payment") === "online");
  if (online && !(await canPayOnline())) return { error: `Betaling på nett er ikke tilgjengelig akkurat nå. Velg å betale ${(await getWords()).atPlace}.` };
  const start = new Date(String(formData.get("start") ?? ""));
  if (Number.isNaN(start.getTime())) return { error: "Velg en tid." };
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const phone = rawPhone ? normalizeMobile(rawPhone) : null;
  if (!phone) return { error: "Skriv inn et norsk mobilnummer med 8 siffer, så vi kan nå deg om timen." };
  const message = String(formData.get("message") ?? "").trim().slice(0, 500);

  const staffId = Number(formData.get("staffId")) || null;
  const who = { userId: customer.id, name: customer.name, email: customer.email, phone, message };

  if (online) {
    const h = await headers();
    const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    const giftCardCode = String(formData.get("giftCard") ?? "").trim();
    const method: OnlineMethod = formData.get("method") === "vipps" ? "vipps" : "card";
    const started = await startOnlineBooking({ service, staffId, start, customer: who, giftCardCode: giftCardCode || undefined, baseUrl, method });
    if ("error" in started) return { error: started.error };
    redirect(started.url);
  }

  const result = await createBooking({
    service,
    staffId,
    start,
    customer: who,
    payment: "clinic",
    status: "confirmed",
    source: "nett",
  });
  if ("error" in result) return { error: result.error };
  const id = result.booking.id;
  await afterForTenant(() => sendBookingConfirmedEmails(id));
  redirect(`/konto/timer?bestilt=${result.booking.publicId}`);
}
