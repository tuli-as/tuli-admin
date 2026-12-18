"use server";

import { hasDatabase } from "@/db";
import { sendEmail, emailBaseUrl } from "@/lib/email/send";
import { newsletterConfirmEmail } from "@/lib/email/templates";
import { confirmSlot, confirmUrl, isEmail, isSubscribed, markConfirmSent } from "@/lib/newsletter";

export interface SignupState {
  /** Asked to confirm with the link in the e-mail (or already on the list: the same answer, so nobody learns who is) */
  ok?: boolean;
  error?: string;
}

/**
 * The newsletter section's sign-up (Blocks.tsx «nyhetsbrev», Ryan 2026-11-26), without joining the club. Sends a link
 * to confirm; the address goes on the list only when it is confirmed (/nyhetsbrev/bekreft).
 */
export async function signUpForNewsletter(_prev: SignupState, formData: FormData): Promise<SignupState> {
  // Filled in only by bots (the field is hidden from people)
  if (String(formData.get("nettside") ?? "")) return { ok: true };
  const email = String(formData.get("email") ?? "").trim();
  if (!isEmail(email)) return { error: "Skriv inn en gyldig e-postadresse." };
  if (!hasDatabase()) return { error: "Påmeldingen virker ikke akkurat nå. Prøv igjen senere." };
  try {
    if (await isSubscribed(email)) return { ok: true };
    const slot = await confirmSlot(email);
    if (slot === "sent") return { ok: true };
    if (slot === "full") return { error: "Påmeldingen er stengt for i dag. Prøv igjen i morgen." };
    const base = await emailBaseUrl();
    const source = String(formData.get("kilde") ?? "forsiden").slice(0, 40) || "forsiden";
    const sent = await sendEmail(await newsletterConfirmEmail(email.toLowerCase(), await confirmUrl(email, source, base), base));
    if (!sent) return { error: "Vi fikk ikke sendt e-posten. Prøv igjen om litt." };
    await markConfirmSent(email);
    return { ok: true };
  } catch (error) {
    console.error("[nyhetsbrev] sign-up failed", { error: String(error) });
    return { error: "Noe gikk galt. Prøv igjen om litt." };
  }
}
