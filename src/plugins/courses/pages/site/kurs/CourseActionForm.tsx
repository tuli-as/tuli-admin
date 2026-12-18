"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CourseFormState } from "./actions";

/** A small form for one course action (sign up, waitlist, pay, cancel), with its answer under the button */
export default function CourseActionForm({
  action,
  submit,
  children,
  variant = "default",
}: {
  action: (prev: CourseFormState, formData: FormData) => Promise<CourseFormState>;
  submit: string;
  children?: React.ReactNode;
  variant?: "default" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  if (state.waitlist) return <p role="status" className="rounded-xl bg-secondary/70 p-3 text-sm">Du står på ventelisten. Blir en plass ledig, får du en e-post.</p>;
  return (
    <form action={formAction} className="space-y-3">
      {children}
      <Button type="submit" size="lg" variant={variant} disabled={pending} className="w-full rounded-full">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {submit}
      </Button>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}
