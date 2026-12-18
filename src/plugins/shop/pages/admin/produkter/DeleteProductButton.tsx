"use client";

import { Trash2 } from "lucide-react";
import { deleteProduct } from "./actions";

export default function DeleteProductButton({ id, name }: { id: number; name: string }) {
  return (
    <form
      action={deleteProduct}
      onSubmit={(e) => {
        if (!confirm(`Slette «${name}» for godt? Vil du bare ta det bort fra butikken, kan du skjule det i stedet.`)) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
        <Trash2 className="h-4 w-4" aria-hidden />
        Slett produkt
      </button>
    </form>
  );
}
