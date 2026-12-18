import { PLATFORM } from "@/closed/platform";

// Every call to Resend's API goes through here (send.ts, tuli.ts, the sign-up code, notices to Tuli …),
// so one guard covers them all: on a developer's machine (development, PROVISION_LOCAL or EMAIL_SANDBOX)
// an e-mail only ever reaches Tuli's own addresses. Any other recipient is rewritten to a plus address
// at Tuli («ryan+kunde-gmail.com@tuli.no»), with the original address in the subject, and cc/bcc are
// dropped (Ryan 2026-11-28: tests never send to real customers). Pure apart from fetch.

type Payload = Record<string, unknown> & { to?: string | string[]; subject?: string };

/** Whether e-mail is held to Tuli's addresses here */
export function emailSandboxed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "development" || env.PROVISION_LOCAL === "1" || env.EMAIL_SANDBOX === "1";
}

const SANDBOX_INBOX = () => (process.env.EMAIL_SANDBOX_TO || PLATFORM.sandboxInbox).trim().toLowerCase();

const isTuli = (address: string) => address.trim().toLowerCase().replace(/>$/, "").endsWith(`@${PLATFORM.domain}`);

/** «Kari <kari@gmail.com>» → «ryan+kari-gmail.com@tuli.no» (or the address itself when it is Tuli's) */
export function sandboxAddress(address: string, inbox = SANDBOX_INBOX()): string {
  if (isTuli(address)) return address;
  const bare = (/<([^>]+)>/.exec(address)?.[1] ?? address).trim().toLowerCase();
  const tag = bare.replace("@", "-").replace(/[^a-z0-9.-]/g, "").slice(0, 60);
  const [local, domain] = inbox.split("@");
  return `${local}+${tag}@${domain}`;
}

/** The same e-mail, addressed only to Tuli */
export function sandboxPayload(p: Payload, inbox = SANDBOX_INBOX()): Payload {
  const to = p.to === undefined ? [] : Array.isArray(p.to) ? p.to : [p.to];
  const outside = to.filter((a) => !isTuli(a));
  const { cc: _cc, bcc: _bcc, ...rest } = p;
  void _cc;
  void _bcc;
  return {
    ...rest,
    to: to.map((a) => sandboxAddress(a, inbox)),
    ...(outside.length && typeof p.subject === "string" ? { subject: `[til ${outside.join(", ")}] ${p.subject}` } : {}),
  };
}

/** POST to Resend (path «/emails» or «/emails/batch») with this key */
export function resendPost(path: "/emails" | "/emails/batch", key: string, body: Payload | Payload[]): Promise<Response> {
  const safe = emailSandboxed() ? (Array.isArray(body) ? body.map((b) => sandboxPayload(b)) : sandboxPayload(body)) : body;
  return fetch(`https://api.resend.com${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(safe),
  });
}
