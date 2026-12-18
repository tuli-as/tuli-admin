"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { setProductStock } from "./actions";

/** Inline stock field in the product list: saves on Enter or when leaving the field. */
export default function QuickStock({ id, name, stock, low }: { id: number; name: string; stock: number | null; low: boolean }) {
  const initial = stock == null ? "" : String(stock);
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [justSaved, setJustSaved] = useState(false);

  const save = () => {
    if (value === saved) return;
    startTransition(async () => {
      const result = await setProductStock(id, value);
      if (result.error) {
        toast.error(result.error);
        setValue(saved);
        return;
      }
      setSaved(value);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1500);
    });
  };

  return (
    <div className="relative">
      <input
        inputMode="numeric"
        value={value}
        placeholder="–"
        aria-label={`Lager for ${name}`}
        title="Tomt = lager telles ikke"
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === "Escape") setValue(saved);
        }}
        className={cn(
          "h-9 w-20 rounded-lg border bg-background px-2 text-right text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring",
          low && "border-danger-line bg-danger-soft text-danger",
          value === "0" && "border-danger-line bg-danger-soft text-danger"
        )}
      />
      <span className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2" aria-live="polite">
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : justSaved ? (
          <Check className="h-4 w-4 text-primary" aria-label="Lagret" />
        ) : null}
      </span>
    </div>
  );
}
