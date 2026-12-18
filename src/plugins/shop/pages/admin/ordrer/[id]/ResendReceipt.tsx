"use client";

import { useActionState } from "react";
import { Check, Loader2, Mail } from "lucide-react";
import { resendReceipt } from "../actions";

/** Sends the order confirmation (receipt) to the customer again */
export default function ResendReceipt({ id, email }: { id: number; email: string }) {
  const [state, action, pending] = useActionState(resendReceipt, {});
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-1.5 text-primary hover:underline underline-offset-2 disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : state.sent ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Mail className="h-3.5 w-3.5" aria-hidden />}
        {state.sent ? `Kvittering sendt til ${email}` : "Send kvittering på nytt"}
      </button>
      {state.error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
