"use server";

import { redirect } from "next/navigation";
import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { getCustomer, safeReturnPath } from "@/lib/auth/customer";
import { findUserIdByEmail, isClubMember, joinClub, leaveClub, setSmsConsent } from "@/plugins/club/api/club";
import { pushToAdminsLater } from "@/lib/push/admin";
import { customerText } from "@/lib/push/text";
import { normalizeMobile } from "@/lib/phone";
import { notifyNewSignups } from "@/lib/email/notify";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { afterForTenant, hasModule } from "@/lib/tenant/context";

export interface AccountFormState {
  error?: string;
}

const field = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

type AuthError = { message?: string; status?: number; code?: string } | null | undefined;

function logAuthError(action: string, error: AuthError) {
  console.error(`[customer-auth] ${action} failed`, { status: error?.status, code: error?.code, message: error?.message });
}

export async function customerSignIn(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  if (!(await isAuthConfigured())) return { error: "Innlogging er ikke tilgjengelig akkurat nå." };
  const { error } = await (await getAuth()).signIn.email({
    email: field(formData, "email").toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) {
    logAuthError("signIn", error);
    return {
      error:
        error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? "Feil e-post eller passord."
          : error.status === 429
          ? "For mange forsøk. Vent et minutt og prøv igjen."
          : "Kunne ikke logge inn akkurat nå. Prøv igjen om litt.",
    };
  }
  redirect(safeReturnPath(field(formData, "neste")));
}

export async function customerSignUp(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  if (!(await isAuthConfigured())) return { error: "Registrering er ikke tilgjengelig akkurat nå." };
  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name) return { error: "Skriv inn navnet ditt." };
  if (password.length < 8) return { error: "Passordet må ha minst 8 tegn." };
  const sms = smsChoice(formData);
  if (sms === "invalid") return { error: "Skriv inn et norsk mobilnummer med 8 siffer, eller fjern haken for SMS." };

  const { error } = await (await getAuth()).signUp.email({ name, email, password });
  if (error) {
    logAuthError("signUp", error);
    return {
      error: error.message?.toLowerCase().includes("exist")
        ? "Det finnes allerede en konto med denne e-posten. Logg inn i stedet."
        : "Kunne ikke opprette konto akkurat nå. Prøv igjen om litt.",
    };
  }

  // Joining the club is an active choice: a checkbox in the form, or the form on /kundeklubb
  const club = field(formData, "club");
  let member = false;
  if (club && (await hasModule("club"))) {
    try {
      const id = await findUserIdByEmail(email);
      if (id) await joinClub({ id, email, name }, club === "kundeklubb" ? "kundeklubb" : "registrering", sms);
      member = Boolean(id);
    } catch (error) {
      // The account exists; they can join from the account page
      console.error("[club] could not register membership at sign-up", { error: String(error) });
    }
  }
  await afterForTenant(() => notifyNewSignups().catch((error) => console.error("[signup] notice failed", { error: String(error) })));
  // To the phones with the Tuli app (docs/mobilapp.md): never the name
  await pushToAdminsLater("kunde", customerText(member));
  redirect(safeReturnPath(field(formData, "neste")));
}

/** The SMS part of a club form: a number when they said yes, null when not, "invalid" for a bad number */
function smsChoice(formData: FormData): string | null | "invalid" {
  if (formData.get("smsConsent") !== "on") return null;
  return normalizeMobile(field(formData, "smsPhone")) ?? "invalid";
}

/** For logged-in customers: join from the account page or /kundeklubb */
export async function joinClubAction(formData: FormData): Promise<void> {
  const customer = await getCustomer();
  if (!customer) redirect("/konto/logg-inn?neste=/kundeklubb");
  if (!(await hasModule("club"))) redirect("/konto");
  const sms = smsChoice(formData);
  // The form checks the number in the browser; a bad one here just means no SMS
  const before = await isClubMember(customer.id);
  await joinClub(customer, field(formData, "source") || "konto", sms === "invalid" ? null : sms);
  if (!before) await pushToAdminsLater("kunde", customerText(true));
  await revalidateSitePath("/konto");
  await revalidateSitePath("/kundeklubb");
}

export interface SmsState {
  error?: string;
  saved?: boolean;
}

/** Members on the account page: start or stop offers by SMS */
export async function updateSmsAction(_prev: SmsState, formData: FormData): Promise<SmsState> {
  const customer = await getCustomer();
  if (!customer) redirect("/konto/logg-inn");
  if (formData.get("stop") === "1") {
    await setSmsConsent(customer.id, null);
  } else {
    const phone = normalizeMobile(field(formData, "smsPhone"));
    if (!phone) return { error: "Skriv inn et norsk mobilnummer med 8 siffer." };
    await setSmsConsent(customer.id, phone);
  }
  await revalidateSitePath("/konto");
  return { saved: true };
}

export async function leaveClubAction(): Promise<void> {
  const customer = await getCustomer();
  if (!customer) redirect("/konto/logg-inn");
  await leaveClub(customer.id);
  await revalidateSitePath("/konto");
  await revalidateSitePath("/kundeklubb");
}

export async function customerSignOut(): Promise<void> {
  if ((await isAuthConfigured())) await (await getAuth()).signOut();
  redirect("/");
}
