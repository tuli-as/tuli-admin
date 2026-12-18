"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { hasModule } from "@/lib/tenant/context";
import { getBooking, getBookingService, resizeBooking, setBookingStatus } from "../../lib/data";
import { bookForBusiness, cancelForBusiness, moveForBusiness } from "../../lib/manage";
import { sendBookingFee, captureBookingVipps } from "../../lib/payment";
import { getBookingRules } from "../../lib/settings";
import { headers } from "next/headers";
import { formatMinutes, osloParts, osloToUtc, parseTime } from "@/lib/booking/time";
import type { FormState } from "@/lib/form-state";

// Admin → Booking: bookings made by phone, moving them, and marking them as attended, not attended
// or cancelled. The customer gets an e-mail (when the booking has an address) for each.

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

async function guard() {
  const admin = await requireAdmin("/admin/booking");
  if (!(await hasModule("booking"))) throw new Error("Booking er ikke slått på");
  return admin;
}

export async function createAdminBooking(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await guard();
  const service = await getBookingService(Number(formData.get("serviceId")));
  if (!service) return { error: "Velg en tjeneste." };
  const start = new Date(String(formData.get("start") ?? ""));
  if (Number.isNaN(start.getTime())) return { error: "Velg en tid." };
  const name = text(formData, "name", 120);
  if (!name) return { error: "Skriv inn navnet på kunden." };
  const email = text(formData, "email", 200).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-postadressen ser ikke riktig ut." };
  const result = await bookForBusiness({
    service,
    staffId: Number(formData.get("staffId")) || null,
    start,
    customer: { name, email, phone: text(formData, "phone", 30), message: text(formData, "message", 500) },
    source: "admin",
    createdBy: admin.email,
    admin: true,
    extraMin: extraOf(formData),
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/admin/booking", "layout");
  redirect(`/admin/booking/time/${result.booking.id}?ny=1`);
}

/** «+15», «-15» … from the length choice in Ny time; at most two hours either way */
function extraOf(formData: FormData): number {
  const n = Number(formData.get("extra") || 0);
  return Number.isInteger(n) && Math.abs(n) <= 120 ? n : 0;
}

/** The booking 15 minutes longer or shorter (the buttons on the booking) */
export async function resizeAdminBooking(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const id = Number(formData.get("id"));
  const delta = Number(formData.get("delta"));
  if (!Number.isInteger(id) || ![-15, 15].includes(delta)) return { error: "Last siden på nytt." };
  const result = await resizeBooking(id, delta);
  if ("error" in result) return { error: result.error };
  revalidatePath("/admin/booking", "layout");
  return { ok: `Timen varer nå til ${formatMinutes(osloParts(result.endsAt).minutes)}.` };
}

export async function moveAdminBooking(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const id = Number(formData.get("id"));
  const date = text(formData, "date", 10);
  const minutes = parseTime(text(formData, "time", 5));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || minutes === null) return { error: "Velg dato og klokkeslett, for eksempel 10:30." };
  const start = osloToUtc(date, minutes);
  if (osloParts(start).minutes !== minutes) return { error: "Det klokkeslettet finnes ikke den dagen (sommertid)." };
  const result = await moveForBusiness(id, start, Number(formData.get("staffId")));
  if ("error" in result) return { error: result.error };
  revalidatePath("/admin/booking", "layout");
  return { ok: "Timen er flyttet." };
}

export async function changeBookingStatus(formData: FormData) {
  const admin = await guard();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status"));
  if (status !== "cancelled" && status !== "no_show" && status !== "completed" && status !== "confirmed") return;
  const data = await getBooking(id);
  if (!data) return;
  // A booking waiting for online payment is only cancelled here, never marked as attended
  if (data.booking.status === "held" && status !== "cancelled") return;
  if (status === "cancelled") {
    // Paid online: refunded (card) and put back (gift card)
    // «Vi avlyser»: the business cancelled, so no fee can follow (feeReason)
    await cancelForBusiness(id, formData.get("hvem") === "oss" ? `bedrift:${admin.email}` : admin.email);
  } else {
    await setBookingStatus(id, status, admin.email);
    // Paid with Vipps: the reservation is taken now the time is attended or missed (the hourly job retries)
    if (status === "completed" || status === "no_show") {
      await captureBookingVipps(id).catch((error) => console.error("[booking] Vipps capture failed", { bookingId: id, error: String(error) }));
    }
  }
  revalidatePath("/admin/booking", "layout");
}

/** E-mails the customer a payment link for the no-show / late cancellation fee from the booking rules */
export async function sendFee(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const id = Number(formData.get("id"));
  const { noShowFeeOre } = await getBookingRules();
  const h = await headers();
  const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const error = await sendBookingFee(id, noShowFeeOre, baseUrl);
  // Also when the e-mail failed: the fee may be set, and the page then shows the link to send another way
  revalidatePath("/admin/booking", "layout");
  if (error) return { error };
  return { ok: "Betalingslenken er sendt på e-post." };
}
