"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasModule } from "@/lib/tenant/context";
import { startFeeCheckout } from "../../../../lib/payment";

export async function payFee(formData: FormData) {
  if (!(await hasModule("booking"))) return;
  const h = await headers();
  const baseUrl = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const url = await startFeeCheckout(String(formData.get("id") ?? ""), baseUrl);
  redirect(url ?? `/bestill/gebyr?id=${encodeURIComponent(String(formData.get("id") ?? ""))}`);
}
