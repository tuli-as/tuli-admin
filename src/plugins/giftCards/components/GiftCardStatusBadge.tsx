import type { GiftCard } from "../lib/gift-cards";
import { StatusBadge, type Tone } from "@/components/admin/page-kit";

// A gift card's status in the admin, in the shared colours (only the admin shows it)
export function giftCardStatus(card: GiftCard, now = new Date()): { label: string; tone: Tone } {
  if (card.status === "pending") return { label: "Ikke betalt", tone: "neutral" };
  if (card.status === "cancelled") return { label: "Kansellert", tone: "danger" };
  if (card.balanceOre <= 0) return { label: "Brukt opp", tone: "neutral" };
  if (card.expiresAt && card.expiresAt <= now) return { label: "Utløpt", tone: "warn" };
  return { label: "Aktiv", tone: "ok" };
}

export default function GiftCardStatusBadge({ card, className }: { card: GiftCard; className?: string }) {
  const { label, tone } = giftCardStatus(card);
  return (
    <StatusBadge tone={tone} className={className}>
      {label}
    </StatusBadge>
  );
}
