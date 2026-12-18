"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";

const codeInput =
  "h-10 w-36 rounded-full border bg-background px-4 text-center font-mono text-base tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-ring";

/** E-mail confirmation with a 6-digit code from the business's login (Neon Auth, or the platform's). Confirmed e-mail lets Google link automatically. */
export default function VerifyEmailButton({ email }: { email: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"start" | "code">("start");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setMessage(null);
    const { error } = await (await authClient())
      .emailOtp.sendVerificationOtp({ email, type: "email-verification" })
      .catch(() => ({ error: true }));
    setBusy(false);
    if (error) setMessage({ ok: false, text: "Kunne ikke sende koden. Prøv igjen om litt." });
    else {
      setStep("code");
      setMessage({ ok: true, text: `Vi har sendt en kode til ${email}. Den gjelder i 10 minutter.` });
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { error } = await (await authClient())
      .emailOtp.verifyEmail({ email, otp: code.replace(/\D/g, "") })
      .catch(() => ({ error: true }));
    setBusy(false);
    if (error) setMessage({ ok: false, text: "Koden stemmer ikke eller har gått ut. Sjekk koden, eller send en ny." });
    else router.replace("/konto?bekreftet=1");
  };

  return (
    <div className="w-full sm:w-auto">
      {step === "start" ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={send}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Send kode på e-post
          </button>
          <button type="button" onClick={() => setStep("code")} className="px-2 text-sm text-foreground/65 underline-offset-4 hover:underline">
            Jeg har en kode
          </button>
        </div>
      ) : (
        <form onSubmit={verify} className="flex flex-wrap items-center gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            required
            placeholder="123456"
            aria-label="Kode fra e-posten"
            className={codeInput}
            autoFocus
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Bekreft
          </button>
          <button type="button" onClick={send} disabled={busy} className="px-2 text-sm text-foreground/65 underline-offset-4 hover:underline">
            Send ny kode
          </button>
        </form>
      )}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`mt-2 text-sm ${message.ok ? "text-[#4C5F44]" : "text-[#7A4A42]"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
