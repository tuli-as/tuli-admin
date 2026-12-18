"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

const inputClass =
  "h-12 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

export default function ResetPasswordForm({ loginPath }: { loginPath: string }) {
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await (await authClient())
      .forgetPassword.emailOtp({ email: email.trim().toLowerCase() })
      .catch(() => ({ error: true }));
    setBusy(false);
    // Same answer whether or not the account exists, so the form cannot be used to look up e-mails
    if (error) setError("Kunne ikke sende koden akkurat nå. Prøv igjen om litt.");
    else setStep("code");
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError("Passordet må ha minst 8 tegn.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await (await authClient())
      .emailOtp.resetPassword({ email: email.trim().toLowerCase(), otp: code.replace(/\D/g, ""), password })
      .catch(() => ({ error: true }));
    setBusy(false);
    if (error) setError("Koden stemmer ikke eller har gått ut. Sjekk koden, eller send en ny.");
    else setStep("done");
  };

  if (step === "done") {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <p className="mt-4 font-serif text-2xl">Passordet er endret</p>
        <p className="mt-1 text-sm text-foreground/70">Logg inn med det nye passordet.</p>
        <Button asChild size="lg" className="mt-6 h-12 w-full rounded-full">
          <Link href={loginPath}>Til innlogging</Link>
        </Button>
      </div>
    );
  }

  if (step === "email") {
    return (
      <form onSubmit={sendCode} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">E-post</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>
        {error && <p role="alert" className="rounded-xl bg-[#F7EEEB] px-4 py-3 text-sm text-[#7A4A42]">{error}</p>}
        <Button type="submit" size="lg" disabled={busy} className="h-12 w-full rounded-full">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Send kode
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={reset} className="space-y-4">
      <p className="rounded-xl bg-secondary/70 px-4 py-3 text-sm">
        Har du konto med <span className="font-medium">{email}</span>, får du en kode på e-post nå. Den gjelder i 10 minutter.
      </p>
      <div className="space-y-1.5">
        <label htmlFor="code" className="text-sm font-medium">Kode fra e-posten</label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`${inputClass} text-center font-mono tracking-[0.3em]`}
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">Nytt passord (minst 8 tegn)</label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
      </div>
      {error && <p role="alert" className="rounded-xl bg-[#F7EEEB] px-4 py-3 text-sm text-[#7A4A42]">{error}</p>}
      <Button type="submit" size="lg" disabled={busy} className="h-12 w-full rounded-full">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Lagre nytt passord
      </Button>
      <button type="button" onClick={() => sendCode()} disabled={busy} className="w-full text-sm text-foreground/65 underline-offset-4 hover:underline">
        Send ny kode
      </button>
    </form>
  );
}
