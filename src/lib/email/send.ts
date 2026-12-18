import "server-only";
import { getTenant } from "@/lib/tenant/context";
import { emailKey } from "@/lib/tenant/platform-keys";
import { withTuliFooter } from "./levert-av";
import { resendPost } from "./resend";
import { isAdminEmail } from "@/lib/auth/admin";
import { isLive } from "@/lib/live/rules";

// E-mail through Resend (https://resend.com), called over its REST API. Tuli is the provider: every
// business sends through Tuli's Resend account (PLATFORM_RESEND_API_KEY, src/lib/tenant/platform-keys.ts,
// docs/epost.md), and each e-mail is tagged with the business, so Resend shows what each one sends.
//
// Per business, in the register:
//   EMAIL_FROM          its own sender, e.g. "Linde Hudklinikk <ordre@lindehud.no>", once its domain is verified in
//                       Tuli's Resend; without it, "<Bedrift> <post@send.tuli.no>"
//   RESEND_API_KEY      only while a business is moved over: its own Resend key, used until removed
//   ORDER_NOTIFY_EMAIL  the business's inbox for sales notices (default: its public e-mail); every
//                       admin gets them too

export const isEmailConfigured = async () => Boolean(await emailKey());

/** Links in e-mails: the business's public address */
export async function emailBaseUrl(): Promise<string> {
  return (await getTenant()).settings.siteUrl;
}

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe for newsletters */
  headers?: Record<string, string>;
}

type Sender = { from: string; replyTo: string; tags?: { name: string; value: string }[] };

async function sender(): Promise<Sender> {
  const [tenant, keys] = await Promise.all([getTenant(), emailKey()]);
  return {
      from: keys?.from || `${tenant.name} <onboarding@resend.dev>`,
      replyTo: tenant.settings.email,
      // Which business sent it, in Tuli's Resend (letters, digits, _ and - only)
      ...(keys?.provider === "tuli" ? { tags: [{ name: "bedrift", value: tenant.id.replace(/[^A-Za-z0-9_-]/g, "_") }] } : {}),
    };
  }

  // Every e-mail ends with «Tjenesten er levert med Tuli.no» and the pixel flower (levert-av.ts)
  const payload = (original: Email, from: Sender) => {
    const email = withTuliFooter(original);
    return {
    from: from.from,
    to: [email.to],
    subject: email.subject,
    html: email.html,
    text: email.text,
    // The sending domain has no inbox, so replies go to the business unless the e-mail says otherwise
    reply_to: email.replyTo || from.replyTo,
    ...(email.headers ? { headers: email.headers } : {}),
    ...(from.tags ? { tags: from.tags } : {}),
  };
};

/**
 * A business that is not live (src/lib/live/rules.ts) sends nothing to its customers: only to the
 * people with access to its admin (codes, invitations, tests). Sending to customers is going live.
 */
async function mayReach(to: string): Promise<boolean> {
  return isLive(await getTenant()) || (await isAdminEmail(to));
}

/** Sends one e-mail. Never throws: a failed e-mail must not break a payment or an admin action. */
export async function sendEmail(email: Email): Promise<boolean> {
  if (!(await mayReach(email.to))) {
    console.info("[email] not live: e-mail to a customer held back", { subject: email.subject });
    return false;
  }
  const key = (await emailKey())?.key;
  if (!key) {
    console.warn("[email] no Resend key (PLATFORM_RESEND_API_KEY); not sent", { subject: email.subject });
    return false;
  }
  try {
    const from = await sender();
    const response = await resendPost("/emails", key, payload(email, from));
    if (!response.ok) {
      console.error("[email] Resend refused the e-mail", { subject: email.subject, status: response.status, body: (await response.text()).slice(0, 300) });
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] could not reach Resend", { subject: email.subject, error: String(error) });
    return false;
  }
}

export type BatchResult = { ok: true } | { ok: false; error: string; /** Over the daily or monthly limit: try again tomorrow */ quota: boolean };

/** Up to 100 e-mails in one call (Resend's batch API). All or nothing. */
export async function sendBatch(emails: Email[]): Promise<BatchResult> {
  const key = (await emailKey())?.key;
  if (!key) return { ok: false, error: "E-post er ikke satt opp ennå", quota: false };
  if (emails.length === 0) return { ok: true };
  if (!isLive(await getTenant())) return { ok: false, error: "Gå live først, så kan dere sende til kundene", quota: false };
  try {
    const from = await sender();
    const response = await resendPost("/emails/batch", key, emails.slice(0, 100).map((e) => payload(e, from)));
    if (response.ok) return { ok: true };
    const body = (await response.text()).slice(0, 300);
    console.error("[email] Resend refused the batch", { count: emails.length, status: response.status, body });
    return { ok: false, error: `Resend svarte ${response.status}`, quota: response.status === 429 || /quota/i.test(body) };
  } catch (error) {
    console.error("[email] could not reach Resend for a batch", { error: String(error) });
    return { ok: false, error: "Fikk ikke kontakt med Resend", quota: false };
  }
}
