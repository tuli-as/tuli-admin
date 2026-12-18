"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signIn } from "./actions";
import GoogleButton, { OrDivider } from "@/components/auth/GoogleButton";

const inputClass =
  "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

/** `email`: filled in, from app.tuli.no/logg-inn (Ryan 2026-11-27). `google`: googleOffered (src/lib/auth/google.ts) */
export default function LoginForm({ email = "", google }: { email?: string; google: boolean }) {
  const [state, action, pending] = useActionState(signIn, {});

  return (
    <>
      {google && (
        <>
          <GoogleButton callbackPath="/admin" errorPath="/admin/logg-inn?feil=google" />
          <OrDivider />
        </>
      )}
      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">E-post</label>
          <input id="email" name="email" type="email" autoComplete="email" defaultValue={email} required className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="text-sm font-medium">Passord</label>
            <Link
              href="/admin/logg-inn/glemt"
              className="text-sm text-foreground/65 underline-offset-4 hover:underline"
            >
              Glemt passord?
            </Link>
          </div>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </div>

        {state.error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {state.error}
          </p>
        )}

        <Button type="submit" size="lg" disabled={pending} className="h-11 w-full rounded-full">
          {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Logg inn
        </Button>
      </form>
    </>
  );
}
