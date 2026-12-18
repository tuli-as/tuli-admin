"use client";

import { Trash2 } from "lucide-react";
import { deleteArticle } from "./actions";

export default function DeleteArticleButton({ id, title }: { id: number; title: string }) {
  return (
    <form
      action={deleteArticle}
      onSubmit={(e) => {
        if (!confirm(`Slette «${title}» for godt? Vil du bare ta den bort fra nettsiden, kan du fjerne haken ved «Publisert» i stedet.`))
          e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
        <Trash2 className="h-4 w-4" aria-hidden /> Slett artikkel
      </button>
    </form>
  );
}
