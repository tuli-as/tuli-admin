"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

const inputClass = "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

type OtpClient = {
  emailOtp: { sendVerificationOtp: (b: { email: string; type: "sign-in" }) => Promise<{ error?: unknown }> };
  signIn: { emailOtp: (b: { email: string; otp: string }) => Promise<{ error?: { message?: string } | null }> };
};

export default function CodeLoginForm() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = async () => (await authClient()) as unknown as OtpClient;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await (await client()).emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "sign-in" }).catch(() => ({ error: true }));
    setBusy(false);
    // The same answer whether or not the address has access, so the form cannot be used to look up e-mails
    if (r.error) setError("Kunne ikke sende koden akkurat nå. Prøv igjen om litt.");
    else setStep("code");
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await (await client()).signIn.emailOtp({ email: email.trim().toLowerCase(), otp: code.replace(/\D/g, "") }).catch(() => ({ error: { message: "" } }));
    if (r.error) {
      setBusy(false);
      setError("Koden stemmer ikke, eller den har gått ut. Prøv igjen, eller be om en ny kode.");
      return;
    }
    window.location.assign("/admin");
  };

  return step === "email" ? (
    <form onSubmit={send} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">E-post</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <Button type="submit" size="lg" disabled={busy} className="h-11 w-full rounded-full">
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Send kode
      </Button>
    </form>
  ) : (
    <form onSubmit={verify} className="space-y-4">
      <p className="text-sm text-foreground/75">Har {email.trim()} tilgang til admin, har vi sendt en kode dit. Den gjelder i 10 minutter.</p>
      <div className="space-y-1.5">
        <label htmlFor="code" className="text-sm font-medium">Koden</label>
        <input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className={`${inputClass} tracking-[0.3em]`} maxLength={8} />
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      <Button type="submit" size="lg" disabled={busy} className="h-11 w-full rounded-full">
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Logg inn
      </Button>
      <button type="button" onClick={() => { setStep("email"); setCode(""); setError(null); }} className="w-full text-sm text-foreground/65 hover:underline">
        Bruk en annen e-post, eller send en ny kode
      </button>
    </form>
  );
}
