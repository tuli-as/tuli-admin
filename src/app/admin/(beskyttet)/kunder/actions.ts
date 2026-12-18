"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { unsubscribe } from "@/lib/admin/subscribers";

/** Takes someone off the newsletter from the admin (e.g. when they ask by e-mail) */
export async function removeFromNewsletter(formData: FormData): Promise<void> {
  await requireAdmin("/admin/kunder");
  const email = String(formData.get("email") ?? "");
  if (email) await unsubscribe(email);
  revalidatePath("/admin/kunder");
}
