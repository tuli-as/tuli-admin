"use server";

import { redirect } from "next/navigation";
import { readConfirm, subscribe } from "@/lib/newsletter";

export async function confirmAction(formData: FormData): Promise<void> {
  const q = Object.fromEntries(["e", "k", "x", "t"].map((key) => [key, String(formData.get(key) ?? "")]));
  const confirmed = await readConfirm(q);
  if (!confirmed) redirect("/nyhetsbrev/bekreft?feil=1");
  await subscribe(confirmed.email, confirmed.source);
  redirect("/nyhetsbrev/bekreft?ferdig=1");
}
