import "server-only";
import { draftMode } from "next/headers";
import { getAdmin } from "@/lib/auth/admin";

// The owner's preview of a website that is not published yet (Ryan 2026-11-22). Visitors see «Kommer
// snart» (src/components/sites/standard/ComingSoon.tsx); an admin of the business who has opened the
// preview (/api/forhandsvisning, which switches on Next's draft mode in that browser) sees the real pages.
//
// Draft mode alone is not enough: its cookie is the same for every business on the deployment, so the
// session is checked too. That is safe here because a request in draft mode is always rendered on the
// spot, never from the pages built ahead of time, and without draft mode nothing below reads the request.

export async function isSitePreview(): Promise<boolean> {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return false;
  return Boolean(await getAdmin());
}
