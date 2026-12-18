"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { getAuthClient } from "@/lib/auth/client";
import { tuliGoogleUrl } from "./actions";

interface Props {
  /** Where to land after signing in. Must be under /konto or /admin: that is where the
   * proxy finishes the Google sign-in (src/proxy.ts). */
  callbackPath: string;
  /** Where to show an error if Google sign-in fails */
  errorPath: string;
  label?: string;
}

export function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
    </svg>
  );
}

export default function GoogleButton({ callbackPath, errorPath, label = "Fortsett med Google" }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const signIn = async () => {
    setPending(true);
    setError(false);
    // Through Tuli-konto on app.tuli.no when the platform runs the business's login (src/lib/auth/bedrift.ts)
    const tuli = await tuliGoogleUrl(callbackPath).catch(() => null);
    if (tuli) {
      window.location.assign(tuli);
      return;
    }
    const origin = window.location.origin;
    const { error } = await getAuthClient()
      .signIn.social({ provider: "google", callbackURL: origin + callbackPath, errorCallbackURL: origin + errorPath })
      .catch(() => ({ error: true }));
    // On success the browser is already on its way to Google
    if (error) {
      setPending(false);
      setError(true);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={signIn}
        disabled={pending}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border bg-background text-[15px] font-medium transition-colors hover:bg-secondary disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleLogo />}
        {label}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-[#7A4A42]">
          Kunne ikke starte innlogging med Google. Prøv igjen, eller bruk e-post og passord.
        </p>
      )}
    </div>
  );
}

/** "eller" between Google and the e-mail form */
export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      eller
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
