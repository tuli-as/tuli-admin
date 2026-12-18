import "server-only";
import { getTenant, tenantSecret } from "./context";
import { platformFrom } from "@/lib/email/platform-sender";

// Keys from Tuli. E-mail: Tuli is the provider for every business (Ryan 2026-11-27), see emailKey. Image
// storage: a business that signed up itself borrows Tuli's shared Blob store, each business in a folder
// of its own; businesses set up by Tuli use their own store, as before.

async function borrows(): Promise<boolean> {
  return (await getTenant()).createdVia === "registrering";
}

/**
 * The key and sender for the business's e-mail. Every business sends through Tuli's Resend account
 * (PLATFORM_RESEND_API_KEY), from its own domain when it is verified there (EMAIL_FROM in the register,
 * e.g. «Linde Hudklinikk <ordre@lindehud.no>», and settings.emailFromVerified), else from Tuli's sending address with
 * its own name (platformFrom).
 * A business that still has its own RESEND_API_KEY in the register keeps using it until the key is
 * removed: that is how a business is moved over (docs/epost.md), with no gap.
 */
export async function emailKey(): Promise<{ key: string; from: string | null; provider: "tuli" | "egen" } | null> {
  const [own, from, tenant] = await Promise.all([tenantSecret("RESEND_API_KEY"), tenantSecret("EMAIL_FROM"), getTenant()]);
  if (own) return { key: own, from, provider: "egen" };
  const tuli = process.env.PLATFORM_RESEND_API_KEY?.trim();
  if (!tuli) return null;
  // Its own domain only once it is verified in Tuli's Resend; until then Resend would refuse it
  return { key: tuli, from: from && tenant.settings.emailFromVerified ? from : platformFrom(tenant.name), provider: "tuli" };
}

/** The business's Blob token, or Tuli's shared store; with the folder the business may write to */
export async function blobKey(): Promise<{ token: string; prefix: string } | null> {
  const own = await tenantSecret("BLOB_READ_WRITE_TOKEN");
  if (own) return { token: own, prefix: "" };
  if (!(await borrows()) || !process.env.PLATFORM_BLOB_READ_WRITE_TOKEN) return null;
  return { token: process.env.PLATFORM_BLOB_READ_WRITE_TOKEN, prefix: `${(await getTenant()).id}/` };
}
