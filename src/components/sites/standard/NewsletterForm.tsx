"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { signUpForNewsletter } from "./newsletter-actions";

/**
 * The e-mail field of the newsletter section. Nothing is sent in the owner's preview (the editor and «Se utkastet i
 * egen fane»), so the owner doesn't sign up while editing; the button says so instead of doing nothing.
 */
export default function NewsletterForm({ preview }: { preview: boolean }) {
  const [state, action, pending] = useActionState(signUpForNewsletter, {});
  const [tried, setTried] = useState(false);
  if (state.ok)
    return (
      <div role="status" className="max-w-md space-y-1">
        <p className="text-lg">Sjekk e-posten din.</p>
        <p className="text-sm opacity-80">Trykk på lenken i e-posten for å bekrefte, så står du på listen. Står du der allerede, trenger du ikke gjøre noe.</p>
      </div>
    );
  return (
    <form action={preview ? undefined : action} onSubmit={
        preview
          ? (e) => {
              e.preventDefault();
              setTried(true);
            }
          : undefined
      } className="w-full max-w-md space-y-3">
      <input type="hidden" name="kilde" value="forsiden" />
      <label className="sr-only" htmlFor="nyhetsbrev-epost">
        E-post
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="nyhetsbrev-epost" name="email" type="email" autoComplete="email" required placeholder="Din e-postadresse" className="h-12 min-w-0 rounded-full border bg-background px-5 text-foreground sm:flex-1" />
        <Button type="submit" size="lg" disabled={pending} className="h-12 rounded-full px-6">
          {pending ? "Melder på …" : "Meld meg på"}
        </Button>
      </div>
      {/* Hidden from people; bots fill it in */}
      <input className="hidden" name="nettside" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {preview && tried && (
        <p role="status" className="text-sm opacity-80">
          Påmeldingen virker ikke i forhåndsvisningen. Den virker når nettsiden er publisert.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <p className="text-xs opacity-70">
        Du kan melde deg av når du vil. Les om hvordan vi behandler e-posten din i{" "}
        <Link href="/personvern" className="underline underline-offset-2">
          personvernerklæringen
        </Link>
        .
      </p>
    </form>
  );
}
