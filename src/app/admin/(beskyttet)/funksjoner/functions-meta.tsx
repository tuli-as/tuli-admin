import type { Package } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SELF_SERVE_MODULES } from "@/lib/tenant/industry";
import { pluginCard, type FunctionCard } from "@/plugins/admin";
import { PAYMENT_PLUGINS, SELF_SERVE_IDS } from "@/plugins/registry";

// The functions a business switches on itself, as Oversikt shows them: their names, what they are, their
// colours and where the work is done. Each plugin has its card (`card` in src/plugins/<id>/admin.ts); this
// file puts them together. Shared by the board (FunctionsBoard.tsx, a client component) and the guides
// (guide-catalog.ts, server pages), so it is a plain module.

export type SelfServe = (typeof SELF_SERVE_MODULES)[number];

export interface Fn extends FunctionCard {
  /** Takes payment, so card payment has to be set up before customers can pay (`takesPayment` in the manifest) */
  pays?: true;
}

const withPays = (id: SelfServe, card: FunctionCard): Fn => (PAYMENT_PLUGINS.includes(id) ? { ...card, pays: true } : card);

export const FUNCTIONS = Object.fromEntries(SELF_SERVE_IDS.map((id) => [id, withPays(id, pluginCard(id)!)])) as Record<SelfServe, Fn>;

/** A function named the business's way: «Tjenester» for a salon, «Behandlinger» for a clinic (words.ts) */
export function namedFn(id: SelfServe, services?: string): Fn {
  return withPays(id, pluginCard(id, services)!);
}

/** The function's icon on its colour */
export function Tile({ icon: Icon, tone, dim, size = "md" }: { icon: typeof Package; tone: [string, string]; dim?: boolean; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] transition-[background-color,color] duration-300",
        size === "sm" ? "h-9 w-9 rounded-[11px]" : size === "md" ? "h-10 w-10 rounded-xl" : "h-14 w-14 rounded-2xl",
        dim && "bg-foreground/[0.06] text-foreground/40"
      )}
      style={dim ? undefined : { backgroundColor: tone[0], color: tone[1] }}
    >
      <Icon className={size === "lg" ? "h-6 w-6" : "h-[18px] w-[18px]"} />
    </span>
  );
}
