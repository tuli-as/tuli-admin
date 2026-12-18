"use client";

import { revokeKeyAction } from "./actions";

export default function RevokeKeyButton({ id, navn }: { id: string; navn: string }) {
  return (
    <form
      action={revokeKeyAction}
      onSubmit={(e) => {
        if (!confirm(`Trekke tilbake «${navn}»? Assistenter som bruker den, mister tilgangen med en gang.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-sm text-danger underline-offset-4 hover:underline">
        Trekk tilbake
      </button>
    </form>
  );
}
