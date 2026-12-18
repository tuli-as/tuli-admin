"use client";

import { removeAdminAction } from "./actions";

export default function RemoveAdminButton({ email }: { email: string }) {
  return (
    <form
      action={removeAdminAction}
      onSubmit={(e) => {
        if (!confirm(`Fjerne admin-tilgangen til ${email}? Kontoen deres beholdes som vanlig kundekonto.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="email" value={email} />
      <button type="submit" className="text-sm text-danger hover:underline underline-offset-4">
        Fjern tilgang
      </button>
    </form>
  );
}
