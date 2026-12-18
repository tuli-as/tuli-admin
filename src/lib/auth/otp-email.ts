import "server-only";
import { getTenant } from "@/lib/tenant/context";
import { runWithTenant } from "@/lib/tenant/scope";
import { sendEmail } from "@/lib/email/send";
import { isAdminEmail } from "@/lib/auth/admin";
import type { SendOtp } from "./bedrift";

// The e-mail with a six-digit code, for businesses whose login the platform runs
// (src/lib/auth/bedrift.ts): confirm the e-mail, or set a new password. Sent with the business's
// own e-mail key, or Tuli's (src/lib/tenant/platform-keys.ts). On this machine without a key the
// code is written to the server log instead, never in production.

const esc = (s: string) => s.replace(/[<>&"]/g, "");

export const sendOtpEmail: SendOtp = ({ tenantId, email, otp, type }) =>
  runWithTenant(tenantId, async () => {
    // Logging in with a code makes the account the first time (/admin/logg-inn/kode): only for people
    // with access to the admin, so it is no way to make accounts for anyone else. Quietly nothing.
    if (type === "sign-in" && !(await isAdminEmail(email))) return;
    const name = (await getTenant()).settings.companyName;
    const what = type === "forget-password" ? "lage et nytt passord" : type === "email-verification" ? "bekrefte e-posten din" : "logge inn";
    const text = `Koden din er ${otp}\n\nSkriv den inn for å ${what} hos ${name}. Koden gjelder i 10 minutter.\n\nHar du ikke bedt om dette, kan du se bort fra e-posten.`;
    const html = `<p style="font:16px/1.5 system-ui">Koden din er</p><p style="font:600 32px/1 system-ui;letter-spacing:6px">${otp}</p><p style="font:16px/1.5 system-ui">Skriv den inn for å ${what} hos ${esc(name)}. Koden gjelder i 10 minutter.</p><p style="font:14px/1.5 system-ui;color:#655e54">Har du ikke bedt om dette, kan du se bort fra e-posten.</p>`;
    const sent = await sendEmail({ to: email, subject: `${otp} er koden din hos ${name}`, text, html });
    if (!sent && process.env.NODE_ENV === "development") console.info(`[auth] kode til ${email} (bare lokalt): ${otp}`);
    if (!sent && process.env.NODE_ENV !== "development") throw new Error("Kunne ikke sende e-post");
  });
