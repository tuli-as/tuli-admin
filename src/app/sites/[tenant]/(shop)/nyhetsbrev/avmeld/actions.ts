"use server";

import { redirect } from "next/navigation";
import { isValidUnsubscribe, unsubscribe } from "@/lib/newsletter";

export async function unsubscribeAction(formData: FormData): Promise<void> {
  const email = String(formData.get("e") ?? "");
  const token = String(formData.get("t") ?? "");
  if (!email || !await isValidUnsubscribe(email, token)) redirect("/nyhetsbrev/avmeld?feil=1");
  await unsubscribe(email);
  redirect("/nyhetsbrev/avmeld?ferdig=1");
}
