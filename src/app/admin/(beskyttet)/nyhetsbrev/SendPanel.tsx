"use client";

import { useActionState } from "react";
import { Loader2, Send, TestTube2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendNewsletter, sendTestNewsletter } from "./actions";

/** Test to yourself, then send to the club */
export default function SendPanel({ id, audience, perDay, adminEmail }: { id: number; audience: number; perDay: number; adminEmail: string }) {
  const [test, testAction, testing] = useActionState(sendTestNewsletter, {});
  const [send, sendAction, sending] = useActionState(sendNewsletter, {});
  const days = Math.ceil(audience / perDay);

  return (
    <section className="glass-kort rounded-[22px] p-5 text-sm md:p-6" aria-labelledby="send">
      <h2 id="send" className="font-medium">
        Send
      </h2>
      <p className="mt-1 text-foreground/70">
        Går til <span className="font-medium text-foreground">{audience} medlemmer</span> i kundeklubben.
        {days > 1 && ` Sendes i puljer på ${perDay} om dagen, så alle har den i løpet av ${days} dager.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <form action={testAction}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="outline" disabled={testing} className="rounded-full">
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <TestTube2 className="h-4 w-4" />} Send test til {adminEmail}
          </Button>
        </form>
        <form
          action={sendAction}
          onSubmit={(e) => {
            if (!confirm(`Sende nyhetsbrevet til ${audience} medlemmer? Det kan ikke angres.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Button type="submit" disabled={sending} className="rounded-full">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send til {audience} medlemmer
          </Button>
        </form>
      </div>
      {[test, send].map((s, i) =>
        s.error ? (
          <p key={i} role="alert" className="mt-3 text-danger">
            {s.error}
          </p>
        ) : s.message ? (
          <p key={i} role="status" className="mt-3 text-ok">
            {s.message}
          </p>
        ) : null
      )}
    </section>
  );
}
