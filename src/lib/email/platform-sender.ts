import { PLATFORM } from "@/closed/platform";

// Tuli is the e-mail provider for every business (Ryan 2026-11-27): all e-mail goes out through Tuli's
// Resend account (PLATFORM_RESEND_API_KEY). A business without its own domain verified there sends from
// Tuli's sending subdomain with its own name, «Linde Hudklinikk <post@send.tuli.no>»; replies go to the business's own
// e-mail (reply_to). The subdomain keeps the reputation of tuli.no itself apart from the businesses'
// newsletters. Pure, so it can be used anywhere (no server-only).

/** Tuli's sending address: PLATFORM_EMAIL_FROM_ADDRESS, or post@send.tuli.no */
export function platformFromAddress(): string {
  return process.env.PLATFORM_EMAIL_FROM_ADDRESS?.trim() || PLATFORM.emailFrom;
}

/** «Name <post@send.tuli.no>», with the name cleaned of characters that would break the header */
export function platformFrom(name: string): string {
  const clean = name.replace(/[<>"\r\n]/g, "").trim() || "Tuli";
  return `${clean} <${platformFromAddress()}>`;
}
