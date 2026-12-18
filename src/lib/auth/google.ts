import "server-only";
import { getTenant } from "@/lib/tenant/context";
import { tuliKontoEnabled } from "./tuli-konto";

/**
 * Whether the login pages show «Fortsett med Google». A business with its own Neon Auth has Google there; one whose
 * login the platform runs needs the platform's Google client (PLATFORM_GOOGLE_CLIENT_ID and the rest).
 */
export async function googleOffered(): Promise<boolean> {
  return (await getTenant()).settings.auth !== "tuli" || tuliKontoEnabled();
}
