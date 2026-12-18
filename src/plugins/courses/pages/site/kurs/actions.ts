"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/auth/customer";
import { customerGate } from "@/lib/live/gate";
import { hasModule } from "@/lib/tenant/context";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { cancelSignup, payOffer, signUp } from "../../../lib/signup";

// Signing up for a course on the website, paying an offer from the waitlist, and cancelling (docs/kurs.md).

export interface CourseFormState {
  error?: string;
  waitlist?: boolean;
}

async function baseUrl() {
  const h = await headers();
  return h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

export async function signUpAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  if (!(await hasModule("courses"))) return { error: "Kurs er ikke tilgjengelig." };
  const closed = await customerGate();
  if (closed) return { error: closed };
  const customer = await getCustomer();
  if (!customer) return { error: "Logg inn for å melde deg på." };
  const phone = String(formData.get("phone") ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, 20);
  const result = await signUp({
    courseId: Number(formData.get("courseId")),
    sessionId: Number(formData.get("sessionId")) || null,
    participant: { userId: customer.id, name: customer.name || customer.email.split("@")[0], email: customer.email, phone },
    baseUrl: await baseUrl(),
    waitlist: formData.get("waitlist") === "1",
  });
  if ("error" in result) return { error: result.error };
  await revalidateSitePath(`/kurs`);
  if ("waitlist" in result) return { waitlist: true };
  redirect(result.url);
}

export async function payOfferAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  const closed = await customerGate();
  if (closed) return { error: closed };
  const customer = await getCustomer();
  if (!customer) return { error: "Logg inn for å betale." };
  const result = await payOffer(String(formData.get("publicId")), customer.id, await baseUrl());
  if ("error" in result) return { error: result.error };
  if ("url" in result) redirect(result.url);
  return {};
}

export async function cancelMineAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  const customer = await getCustomer();
  if (!customer) return { error: "Logg inn først." };
  const result = await cancelSignup(Number(formData.get("signupId")), "kunde", { asCustomer: customer.id });
  if ("error" in result) return { error: result.error };
  await revalidateSitePath("/konto/kurs");
  redirect(`/konto/kurs?avmeldt=${result.refundOre}`);
}
