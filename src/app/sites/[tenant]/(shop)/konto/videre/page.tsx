import { redirect } from "next/navigation";
import { notifyNewSignups } from "@/lib/email/notify";
import { safeReturnPath } from "@/lib/auth/customer";
import { afterForTenant } from "@/lib/tenant/context";

// Reads the address (?…). Said outright, so it also works when no business was built ahead of time (src/lib/tenant/prebuild.ts)
export const dynamic = "force-dynamic";

// Landing page after "Fortsett med Google". It lives under /konto because the proxy
// (src/proxy.ts) finishes the Google sign-in there; then we send the customer on. A first Google
// sign-in creates the account, so this is also where the business hears about those.
export default async function ContinuePage({ searchParams }: { searchParams: Promise<{ neste?: string }> }) {
  const { neste } = await searchParams;
  await afterForTenant(() => notifyNewSignups().catch((error) => console.error("[signup] notice failed", { error: String(error) })));
  redirect(safeReturnPath(neste));
}
