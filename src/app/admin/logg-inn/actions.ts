"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { DRIFT_COOKIE } from "@/lib/auth/drift-pass";
import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { isAdminEmail } from "@/lib/auth/admin";
import { APP_COOKIE } from "@/lib/app/pass";
import { appAdminDevice, deleteAdminDevice } from "@/lib/app/session";

export interface LoginState {
  error?: string;
}

const field = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

type AuthError = { message?: string; status?: number; code?: string; statusText?: string } | null | undefined;

// Log the real Neon Auth error (no passwords) so failures can be diagnosed in the Vercel logs
function logAuthError(action: string, error: AuthError) {
  console.error(`[admin-auth] ${action} failed`, {
    status: error?.status,
    code: error?.code,
    message: error?.message,
    statusText: error?.statusText,
  });
}

function describe(error: AuthError): string {
  const detail = [error?.status, error?.code, error?.message].filter(Boolean).join(" · ");
  return detail ? ` (${detail})` : "";
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!(await isAuthConfigured())) return { error: "Innlogging er ikke satt opp ennå." };
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");

  const { data, error } = await (await getAuth()).signIn.email({ email, password });
  if (error) {
    logAuthError("signIn", error);
    return {
      error:
        error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? "Feil e-post eller passord."
          : error.status === 429
          ? "For mange forsøk. Vent et minutt og prøv igjen."
          : `Kunne ikke logge inn${describe(error)}`,
    };
  }

  if (!(await isAdminEmail(email))) {
    await (await getAuth()).signOut();
    return { error: "Denne brukeren har ikke tilgang til admin. Be en av administratorene om å gi deg tilgang." };
  }
  // Admin only with a confirmed e-mail (src/lib/auth/admin.ts)
  if (!(data as { user?: { emailVerified?: boolean } } | undefined)?.user?.emailVerified) {
    await (await getAuth()).signOut();
    return { error: "E-postadressen din er ikke bekreftet ennå. Logg inn med en kode på e-post eller med Google, så er den bekreftet." };
  }
  redirect("/admin");
}

export async function signOut(): Promise<void> {
  // Also the session from the platform's panel (src/lib/auth/drift-pass.ts)
  (await cookies()).delete(DRIFT_COOKIE);
  // And the Tuli app's: the phone's row goes, with its notifications (src/lib/app/pass.ts)
  const device = await appAdminDevice();
  if (device) await deleteAdminDevice(device.enhet);
  (await cookies()).delete(APP_COOKIE);
  if ((await isAuthConfigured())) await (await getAuth()).signOut();
  redirect("/admin/logg-inn");
}
