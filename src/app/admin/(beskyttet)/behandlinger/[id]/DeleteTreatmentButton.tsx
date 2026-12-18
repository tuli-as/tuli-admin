"use client";

import { Trash2 } from "lucide-react";
import { deleteTreatment } from "../actions";

export default function DeleteTreatmentButton({ id, name }: { id: number; name: string }) {
  return (
    <form
      action={deleteTreatment}
      onSubmit={(e) => {
        if (!confirm(`Slette «${name}» for godt? Vil du bare ta den bort fra nettsiden, kan du skjule den i stedet.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
        <Trash2 className="h-4 w-4" aria-hidden /> Slett behandling
      </button>
    </form>
  );
}
