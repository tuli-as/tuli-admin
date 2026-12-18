"use client";

import { useActionState } from "react";
import { Check, Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMobile } from "@/lib/phone";
import { updateSmsAction } from "./actions";

/** Members: start or stop offers by SMS */
export default function SmsSettings({ phone, consent }: { phone: string; consent: boolean }) {
  const [state, action, pending] = useActionState(updateSmsAction, {});

  return (
    <div className="mt-4 rounded-2xl border bg-card p-5 text-sm shadow-sm">
      <p className="flex items-center gap-2 font-medium">
        <MessageSquare className="h-4 w-4 text-primary" aria-hidden /> Tilbud på SMS
      </p>
      {consent ? (
        <form action={action} className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="stop" value="1" />
          <p className="text-foreground/75">
            Du får tilbud på SMS til <span className="font-medium text-foreground">{formatMobile(phone)}</span>.
          </p>
          <Button type="submit" variant="outline" disabled={pending} className="rounded-full">
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} Slutt å sende SMS
          </Button>
        </form>
      ) : (
        <form action={action} className="mt-2 space-y-3">
          <p className="text-foreground/70">Vil du også få tilbud på SMS? Valgfritt, og du kan slutte når du vil.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              name="smsPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              defaultValue={phone}
              placeholder="Mobilnummer"
              aria-label="Mobilnummer"
              className="h-10 min-w-0 flex-1 rounded-full border bg-background px-4 focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button type="submit" disabled={pending} className="rounded-full">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />} Ja, send meg SMS
            </Button>
          </div>
        </form>
      )}
      {state.error && (
        <p role="alert" className="mt-2 text-[#7A4A42]">
          {state.error}
        </p>
      )}
      {state.saved && !state.error && (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-[#4C5F44]">
          <Check className="h-4 w-4" aria-hidden /> Lagret
        </p>
      )}
    </div>
  );
}
