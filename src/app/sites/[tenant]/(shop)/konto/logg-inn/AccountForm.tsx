"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { customerSignIn, customerSignUp } from "../actions";
import GoogleButton, { OrDivider } from "@/components/auth/GoogleButton";
import SmsOptIn from "@/components/club/SmsOptIn";

const inputClass =
  "h-12 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

interface Props {
  /** «Fortsett med Google» is on offer (googleOffered, src/lib/auth/google.ts) */
  google: boolean;
  next: string;
  initialMode: "login" | "register";
  /** On /kundeklubb: creating an account is joining the club, so no checkbox */
  joinClub?: boolean;
  /**
   * The visitor came from a «Bli medlem» link: the club box is marked out, but never ticked for them. A
   * ticked box is not a yes (consent must be an active choice), and joining also brings offers by e-mail.
   */
  clubHighlight?: boolean;
  /** The club's name, or null when the business has no customer club (no checkbox) */
  clubName?: string | null;
  /** What a member gets, under the box; missing = the words from before */
  clubText?: string;
  /** Offers by e-mail come with the membership (the newsletter); false: not said */
  emailOffers?: boolean;
  /** Ask for a yes to offers by SMS; false where SMS is not offered (simulering 2026-11-29, V12) */
  sms?: boolean;
}

export default function AccountForm({ google, next, initialMode, joinClub = false, clubHighlight = false, clubName = null, clubText, emailOffers = true, sms = true }: Props) {
  const [mode, setMode] = useState(initialMode);
  const [club, setClub] = useState(false);
  const [loginState, loginAction, loginPending] = useActionState(customerSignIn, {});
  const [registerState, registerAction, registerPending] = useActionState(customerSignUp, {});
  const registering = mode === "register";
  const error = registering ? registerState.error : loginState.error;
  const pending = registering ? registerPending : loginPending;

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 rounded-full bg-secondary p-1 text-sm" role="tablist" aria-label="Konto">
        {(
          [
            ["login", "Logg inn"],
            ["register", "Opprett konto"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn("rounded-full py-2.5 transition-colors", mode === m ? "bg-card font-medium shadow-sm" : "text-foreground/65")}
          >
            {label}
          </button>
        ))}
      </div>

      {google && (
        <>
          <GoogleButton
            callbackPath={`/konto/videre?neste=${encodeURIComponent(next)}`}
            errorPath={`/konto/logg-inn?feil=google&neste=${encodeURIComponent(next)}`}
          />
          <OrDivider />
        </>
      )}

      <form action={registering ? registerAction : loginAction} className="space-y-4">
        <input type="hidden" name="neste" value={next} />
        {registering && (
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-sm font-medium">Navn</label>
            <input id="name" name="name" autoComplete="name" required className={inputClass} />
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">E-post</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="text-sm font-medium">
              {registering ? "Passord (minst 8 tegn)" : "Passord"}
            </label>
            {!registering && (
              <Link href="/konto/glemt-passord" className="text-sm text-foreground/65 underline-offset-4 hover:underline">
                Glemt passord?
              </Link>
            )}
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 8 : undefined}
            required
            className={inputClass}
          />
        </div>

        {registering &&
          (joinClub || clubName) &&
          (joinClub ? (
            <input type="hidden" name="club" value="kundeklubb" />
          ) : (
            <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl bg-secondary/60 p-3.5 text-sm leading-snug", clubHighlight && "ring-2 ring-primary/60")}>
              <input
                type="checkbox"
                name="club"
                value="registrering"
                checked={club}
                onChange={(e) => setClub(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>
                <span className="font-medium">Bli medlem i {clubName}</span>
                <span className="block text-foreground/70">
                  {clubText ?? "Gratis. 10 % på første nettordre, medlemsrabatter på behandlinger og tilbud på e-post. Du kan melde deg ut når du vil."}
                </span>
              </span>
            </label>
          ))}

        {sms && registering && (joinClub || club) && <SmsOptIn />}

        {error && (
          <p role="alert" className="rounded-xl bg-[#F7EEEB] px-4 py-3 text-sm text-[#7A4A42]">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" disabled={pending} className="h-12 w-full rounded-full tracking-wider uppercase text-sm">
          {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {registering ? (joinClub ? "Bli medlem" : "Opprett konto") : "Logg inn"}
        </Button>
        {registering && joinClub && (
          <p className="text-center text-xs text-foreground/60">
            {emailOffers ? "Du får medlemsfordelene og tilbud på e-post, og kan melde deg ut når du vil." : "Du får medlemsfordelene, og kan melde deg ut når du vil."} Les{" "}
            <Link href="/personvern" className="underline underline-offset-2">personvernerklæringen</Link>.
          </p>
        )}
      </form>
    </div>
  );
}
