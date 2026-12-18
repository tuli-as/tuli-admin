"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";

export { inputClass } from "./form-styles";

/** A form for a booking server action: shows the error or the message it returns, and a busy button */
export default function ActionForm({
  action,
  submit,
  children,
  className,
  footerClassName,
  onOk,
  variant,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submit: string;
  children: ReactNode;
  className?: string;
  /** The row with the button and the message (for instance to keep it at the bottom while the form scrolls) */
  footerClassName?: string;
  /** Called each time the action has answered without an error */
  onOk?: () => void;
  /** «destructive» for an action that takes something away, such as taking the website down */
  variant?: "default" | "destructive" | "outline" | "green" | "yellow" | "blue" | "orange";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // Once per answer, also when the caller passes a new function on every render
  const seen = useRef<FormState | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && seen.current !== state) {
      seen.current = state;
      // Emptied only once it is saved: the fields then show what was saved, and a form for adding is clear
      form.current?.reset();
      onOk?.();
    }
  }, [state, onOk]);
  // Sent by hand, so React does not empty the form when the answer is an error (simulering 2026-12-01: a
  // wrong price emptied the name, and the length jumped back to 30 while the error was on the screen)
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(data));
  }
  return (
    <form ref={form} action={formAction} onSubmit={send} className={className ?? "space-y-3"}>
      {children}
      <div className={footerClassName ?? "flex flex-wrap items-center gap-3"}>
        <Button type="submit" variant={variant} disabled={pending} className="rounded-full">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {submit}
        </Button>
        <span role="status" aria-live="polite" className="text-sm">
          {state.error ? <span className="text-destructive">{state.error}</span> : state.ok ? <span className="text-ok">{state.ok}</span> : null}
        </span>
      </div>
    </form>
  );
}
