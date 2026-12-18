import "server-only";
import { PLATFORM } from "@/closed/platform";
import { platformFrom } from "./platform-sender";
import { resendPost } from "./resend";
import { withTuliFooter } from "./levert-av";

// «Du er invitert»: to someone the owner invites at sign-up (src/lib/tenant/provision.ts) or under
// Admin → Tilganger. Sent by Tuli with Tuli's Resend key, with the link to the business's admin login.
// The address is not in the link: they write it there, and log in with Google, a password they have,
// or a code by e-mail (/admin/logg-inn/kode). Never throws: an invite that fails must not stop the setup.

const esc = (s: string) => s.replace(/[<>&"]/g, "");

export async function sendInvite({ to, company, inviter, loginUrl }: { to: string; company: string; inviter: string; loginUrl: string }): Promise<boolean> {
  const key = process.env.PLATFORM_RESEND_API_KEY;
  if (!key) {
    console.warn("[invite] no PLATFORM_RESEND_API_KEY; invite not sent");
    return false;
  }
  const who = inviter.trim() || "En kollega";
  const text = `Hei,\n\n${who} har gitt deg tilgang til adminpanelet til ${company} hos Tuli.\n\nLogg inn her med denne e-postadressen (${to}):\n${loginUrl}\n\nHar du Google-konto på adressen, trykker du «Fortsett med Google». Ellers velger du «Få en kode på e-post».\n\nHilsen Tuli`;
  const html = `<!doctype html><html><body style="margin:0;background:#f7f3ea;padding:32px 16px;font:16px/1.55 system-ui,sans-serif;color:#282118">
<div style="max-width:520px;margin:0 auto;background:#fffefa;border:1px solid #e1dbcf;border-radius:16px;padding:28px">
<p style="margin:0 0 12px">Hei,</p>
<p style="margin:0 0 12px"><strong>${esc(who)}</strong> har gitt deg tilgang til adminpanelet til <strong>${esc(company)}</strong> hos Tuli.</p>
<p style="margin:0 0 20px">Logg inn med denne e-postadressen (${esc(to)}).</p>
<p style="margin:0 0 20px"><a href="${esc(loginUrl)}" style="display:inline-block;background:#282118;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Logg inn</a></p>
<p style="margin:0;color:#655e54;font-size:14px">Har du Google-konto på adressen, trykker du «Fortsett med Google». Ellers velger du «Få en kode på e-post».</p>
</div>
<!--tuli-levert-av--></body></html>`;
  const email = withTuliFooter({ to, subject: `${who} har invitert deg til ${company} hos Tuli`, text, html });
  try {
    const res = await resendPost("/emails", key, { from: platformFrom("Tuli"), to: [to], reply_to: PLATFORM.contactEmail, subject: email.subject, text: email.text, html: email.html });
    if (!res.ok) console.error("[invite] Resend refused the invite", { status: res.status });
    return res.ok;
  } catch (error) {
    console.error("[invite] could not reach Resend", { error: String(error) });
    return false;
  }
}
